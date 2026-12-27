import { useCallback, useState } from "react";

import { useAuth } from "@/data/contexts/AuthContext";
import { IVisitorRegistrationRequest } from "@/data/models/visitor.model";
import { cancelMyRegistrationRequest, getMyRegistrationRequest } from "@/data/services/visitor.service";
import { getErrorMessage } from "@/lib/errorMessage";

/**
 * The caller decides when to load, so the home card can refresh the status
 * every time the screen regains focus.
 */
interface VisitorRegistrationStatus {
    request: IVisitorRegistrationRequest | null;
    isLoading: boolean;
    isCancelling: boolean;
    error: string | null;
    reload: () => Promise<void>;
    cancel: () => Promise<void>;
}

export function useVisitorRegistrationStatus(): VisitorRegistrationStatus {
    const { refreshSession } = useAuth();
    const [request, setRequest] = useState<IVisitorRegistrationRequest | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isCancelling, setIsCancelling] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const reload = useCallback(async () => {
        try {
            setIsLoading(true);
            setError(null);

            const result = await getMyRegistrationRequest();
            setRequest(result);

            if (result?.status === "APPROVED") {
                await refreshSession();
            }
        } catch (err) {
            setError(getErrorMessage(err, "Não foi possível carregar seu cadastro."));
        } finally {
            setIsLoading(false);
        }
    }, [refreshSession]);

    const cancel = useCallback(async () => {
        try {
            setIsCancelling(true);
            setError(null);

            await cancelMyRegistrationRequest();
            setRequest(null);
        } catch (err) {
            setError(getErrorMessage(err, "Não foi possível cancelar seu cadastro."));
        } finally {
            setIsCancelling(false);
        }
    }, []);

    return { request, isLoading, isCancelling, error, reload, cancel };
}
