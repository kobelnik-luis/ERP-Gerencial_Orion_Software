/** Só o primeiro nome ("Maria Clara Souza" → "Maria"): é o que aparece como vendedor nos recibos. */
export const primeiroNome = (nome: string | null | undefined) => (nome ?? '').trim().split(/\s+/)[0] ?? ''
