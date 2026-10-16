export interface PatientRegistrationFormState {
  success: boolean;
  message?: string;
  fieldErrors?: Record<string, string>;
}

// Fica fora de actions.ts porque arquivos "use server" só podem exportar funções assíncronas.
export const INITIAL_FORM_STATE: PatientRegistrationFormState = { success: false };
