import { useCallback } from "react";
import { Alert } from "react-native";
import { useRouter, type Href } from "expo-router";
import { useFocusEffect } from "@react-navigation/native";

import { useVisitorRegistrationStatus } from "@/features/visitor/hooks/useVisitorRegistrationStatus";
import { VisitorRegistrationCard } from "./VisitorRegistrationCard";

const REGISTER_ROUTE = "/(protected)/visitor/register" as Href;

export function VisitorRegistrationSection() {
    const router = useRouter();
    const { request, isLoading, isCancelling, error, reload, cancel } = useVisitorRegistrationStatus();

    function confirmCancel() {
        Alert.alert(
            "Cancelar cadastro",
            "Deseja cancelar sua solicitação de cadastro? Você poderá enviar uma nova depois.",
            [
                { text: "Voltar", style: "cancel" },
                { text: "Cancelar cadastro", style: "destructive", onPress: () => void cancel() },
            ],
        );
    }

    useFocusEffect(
        useCallback(() => {
            void reload();
        }, [reload]),
    );

    return (
        <VisitorRegistrationCard
            request={request}
            isLoading={isLoading}
            isCancelling={isCancelling}
            error={error}
            onStartRegistration={() => router.push(REGISTER_ROUTE)}
            onCancelRegistration={confirmCancel}
        />
    );
}
