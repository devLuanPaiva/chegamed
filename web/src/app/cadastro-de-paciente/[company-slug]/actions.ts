"use server";

import { z } from "zod";

import { ApiClientError, apiFetch } from "@/lib/api-client";
import { logJson, serializeError } from "@/lib/logger";

import type { PatientRegistrationFormState } from "./form-state";

const registrationSchema = z
  .object({
    name: z.string().trim().min(1, "Informe o nome completo").max(120, "Nome muito longo"),
    cpf: z
      .string()
      .transform((value) => value.replace(/\D/g, ""))
      .pipe(z.string().length(11, "CPF inválido")),
    birthDate: z.string().min(1, "Informe a data de nascimento"),
    contact: z.string().trim().max(20, "Contato muito longo").optional(),
    address: z.string().trim().max(255, "Endereço muito longo").optional(),
    email: z.email("E-mail inválido").trim().min(1, "Informe o e-mail").max(180),
    password: z.string().min(6, "A senha deve ter entre 6 e 20 caracteres").max(20),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "As senhas não coincidem",
    path: ["confirmPassword"],
  });

export async function submitPatientRegistration(
  companySlug: string,
  _prevState: PatientRegistrationFormState,
  formData: FormData,
): Promise<PatientRegistrationFormState> {
  const rawInput = {
    name: getStringField(formData, "name"),
    cpf: getStringField(formData, "cpf"),
    birthDate: getStringField(formData, "birthDate"),
    contact: getStringField(formData, "contact"),
    address: getStringField(formData, "address"),
    email: getStringField(formData, "email"),
    password: getStringField(formData, "password"),
    confirmPassword: getStringField(formData, "confirmPassword"),
  };

  logJson("info", "patient-registration.submit.received", { companySlug, input: rawInput });

  const parsed = registrationSchema.safeParse(rawInput);

  if (!parsed.success) {
    const fieldErrors = flattenZodIssues(parsed.error.issues);
    logJson("warn", "patient-registration.submit.validation-failed", { companySlug, fieldErrors });
    return { success: false, fieldErrors };
  }

  try {
    await apiFetch<void>(`/public/companies/${companySlug}/patient-registration-requests`, {
      method: "POST",
      body: JSON.stringify({
        name: parsed.data.name,
        cpf: parsed.data.cpf,
        birthDate: parsed.data.birthDate,
        contact: parsed.data.contact || null,
        address: parsed.data.address || null,
        email: parsed.data.email,
        password: parsed.data.password,
      }),
    });

    logJson("info", "patient-registration.submit.succeeded", { companySlug });
    return { success: true };
  } catch (error) {
    logJson("error", "patient-registration.submit.failed", {
      companySlug,
      status: error instanceof ApiClientError ? error.status : null,
      apiErrors: error instanceof ApiClientError ? error.errors : null,
      error: serializeError(error),
    });
    return { success: false, ...mapApiError(error) };
  }
}

function getStringField(formData: FormData, field: string): string {
  const value = formData.get(field);
  return typeof value === "string" ? value : "";
}

function flattenZodIssues(issues: z.core.$ZodIssue[]): Record<string, string> {
  const fieldErrors: Record<string, string> = {};

  for (const issue of issues) {
    const field = issue.path[0]?.toString();
    if (field && !fieldErrors[field]) {
      fieldErrors[field] = issue.message;
    }
  }

  return fieldErrors;
}

const FORM_FIELD_NAMES = new Set([
  "name",
  "cpf",
  "birthDate",
  "contact",
  "address",
  "email",
  "password",
]);

function mapApiError(error: unknown): Pick<PatientRegistrationFormState, "message" | "fieldErrors"> {
  if (!(error instanceof ApiClientError)) {
    return { message: "Não foi possível enviar o cadastro. Tente novamente mais tarde." };
  }

  if (error.errors.length === 0) {
    return { message: error.message };
  }

  const fieldErrors: Record<string, string> = {};
  let message: string | undefined;

  for (const fieldError of error.errors) {
    if (fieldError.field && FORM_FIELD_NAMES.has(fieldError.field)) {
      fieldErrors[fieldError.field] = fieldError.detail;
    } else {
      message = fieldError.detail;
    }
  }

  return { message, fieldErrors };
}
