package com.devluanpaiva.controle_de_remedios.config;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.util.ContentCachingRequestWrapper;
import org.springframework.web.util.ContentCachingResponseWrapper;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

/**
 * Registra, em JSON formatado, a requisição e a resposta das rotas de cadastro de paciente
 * ({@code /public/**} e {@code /visitor/**}) para facilitar a investigação de falhas.
 * Senhas e tokens são ocultados e o CPF é mascarado antes de qualquer dado ser escrito.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class RegistrationRequestLoggingFilter extends OncePerRequestFilter {
    private static final Set<String> LOGGED_PREFIXES = Set.of("/public/", "/visitor/");
    private static final Set<String> REDACTED_FIELDS = Set.of("password", "confirmpassword", "token", "idtoken");
    private static final String CPF_FIELD = "cpf";
    private static final int MAX_BODY_LENGTH = 10_000;

    private final ObjectMapper objectMapper;

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String path = request.getRequestURI();
        return LOGGED_PREFIXES.stream().noneMatch(path::startsWith);
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {

        ContentCachingRequestWrapper wrappedRequest = new ContentCachingRequestWrapper(request, MAX_BODY_LENGTH);
        ContentCachingResponseWrapper wrappedResponse = new ContentCachingResponseWrapper(response);
        long startedAt = System.currentTimeMillis();
        Exception failure = null;

        try {
            filterChain.doFilter(wrappedRequest, wrappedResponse);
        } catch (ServletException | IOException | RuntimeException ex) {
            failure = ex;
            throw ex;
        } finally {
            logExchange(wrappedRequest, wrappedResponse, System.currentTimeMillis() - startedAt, failure);
            wrappedResponse.copyBodyToResponse();
        }
    }

    private void logExchange(
            ContentCachingRequestWrapper request,
            ContentCachingResponseWrapper response,
            long durationMs,
            Exception failure) {

        Map<String, Object> entry = new LinkedHashMap<>();
        entry.put("event", "api.registration.exchange");
        entry.put("method", request.getMethod());
        entry.put("path", request.getRequestURI());
        entry.put("status", response.getStatus());
        entry.put("durationMs", durationMs);
        entry.put("request", parseBody(request.getContentAsByteArray()));
        entry.put("response", parseBody(response.getContentAsByteArray()));

        if (failure != null) {
            entry.put("exception", failure.getClass().getName() + ": " + failure.getMessage());
        }

        String json = toPrettyJson(entry);

        if (failure != null || response.getStatus() >= 500) {
            log.error("{}", json);
        } else if (response.getStatus() >= 400) {
            log.warn("{}", json);
        } else {
            log.info("{}", json);
        }
    }

    private Object parseBody(byte[] content) {
        if (content.length == 0) {
            return null;
        }

        String body = new String(content, StandardCharsets.UTF_8);

        try {
            JsonNode node = objectMapper.readTree(body);
            sanitize(node);
            return node;
        } catch (IOException ex) {
            return body.length() > MAX_BODY_LENGTH ? body.substring(0, MAX_BODY_LENGTH) + "..." : "[corpo não-JSON]";
        }
    }

    private void sanitize(JsonNode node) {
        if (node.isObject()) {
            ObjectNode object = (ObjectNode) node;
            List.copyOf(object.properties().stream().map(Map.Entry::getKey).toList()).forEach(name -> {
                String normalized = name.toLowerCase();
                JsonNode child = object.get(name);

                if (REDACTED_FIELDS.contains(normalized)) {
                    object.put(name, "[REDACTED]");
                } else if (CPF_FIELD.equals(normalized) && child.isTextual()) {
                    object.put(name, maskCpf(child.asText()));
                } else {
                    sanitize(child);
                }
            });
        } else if (node.isArray()) {
            node.forEach(this::sanitize);
        }
    }

    private String maskCpf(String value) {
        String digits = value.replaceAll("\\D", "");
        return digits.length() == 11 ? digits.substring(0, 3) + ".***.***-" + digits.substring(9) : "***";
    }

    private String toPrettyJson(Map<String, Object> entry) {
        try {
            return objectMapper.writerWithDefaultPrettyPrinter().writeValueAsString(entry);
        } catch (IOException ex) {
            return entry.toString();
        }
    }
}
