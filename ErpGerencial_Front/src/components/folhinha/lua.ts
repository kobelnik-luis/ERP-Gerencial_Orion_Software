/**
 * Fases da lua do mês (como na folhinha de parede): nova, crescente, cheia e minguante, com o dia no horário de
 * Brasília. Cálculo de Jean Meeus ("Astronomical Algorithms", cap. 49), com os termos principais: erro de poucos
 * minutos, sem depender de internet.
 */

export type Fase = 'nova' | 'crescente' | 'cheia' | 'minguante'

export type FaseDaLua = { fase: Fase; /** "2027-01-07" */ dia: string }

const RAD = Math.PI / 180
const sen = (graus: number) => Math.sin(graus * RAD)
const cos = (graus: number) => Math.cos(graus * RAD)

/** Data juliana (TT) da fase: k inteiro = lua nova; +0,25 crescente; +0,5 cheia; +0,75 minguante. */
function dataJuliana(k: number): number {
  const T = k / 1236.85
  const T2 = T * T
  const T3 = T2 * T
  const T4 = T3 * T
  let jde = 2451550.09766 + 29.530588861 * k + 0.00015437 * T2 - 0.00000015 * T3 + 0.00000000073 * T4
  const E = 1 - 0.002516 * T - 0.0000074 * T2
  const M = 2.5534 + 29.1053567 * k - 0.0000014 * T2 - 0.00000011 * T3
  const Mp = 201.5643 + 385.81693528 * k + 0.0107582 * T2 + 0.00001238 * T3 - 0.000000058 * T4
  const F = 160.7108 + 390.67050284 * k - 0.0016118 * T2 - 0.00000227 * T3 + 0.000000011 * T4
  const Om = 124.7746 - 1.56375588 * k + 0.0020672 * T2 + 0.00000215 * T3
  const fracao = Math.round((k - Math.floor(k)) * 4) / 4

  if (fracao === 0 || fracao === 0.5) {
    const [a, b, c, d] = fracao === 0 ? [-0.4072, 0.17241, 0.01608, 0.01039] : [-0.40614, 0.17302, 0.01614, 0.01043]
    const [e, f, g] = fracao === 0 ? [0.00739, -0.00514, 0.00208] : [0.00734, -0.00515, 0.00209]
    jde +=
      a * sen(Mp) + b * E * sen(M) + c * sen(2 * Mp) + d * sen(2 * F) + e * E * sen(Mp - M) + f * E * sen(Mp + M) +
      g * E * E * sen(2 * M) - 0.00111 * sen(Mp - 2 * F) - 0.00057 * sen(Mp + 2 * F) + 0.00056 * E * sen(2 * Mp + M) -
      0.00042 * sen(3 * Mp) + 0.00042 * E * sen(M + 2 * F) + 0.00038 * E * sen(M - 2 * F) -
      0.00024 * E * sen(2 * Mp - M) - 0.00017 * sen(Om)
  } else {
    jde +=
      -0.62801 * sen(Mp) + 0.17172 * E * sen(M) - 0.01183 * E * sen(Mp + M) + 0.00862 * sen(2 * Mp) +
      0.00804 * sen(2 * F) + 0.00454 * E * sen(Mp - M) + 0.00204 * E * E * sen(2 * M) - 0.0018 * sen(Mp - 2 * F) -
      0.0007 * sen(Mp + 2 * F) - 0.0004 * sen(3 * Mp) - 0.00034 * E * sen(2 * Mp - M) + 0.00032 * E * sen(M + 2 * F) +
      0.00032 * E * sen(M - 2 * F) - 0.00028 * E * E * sen(Mp + 2 * M) + 0.00027 * E * sen(2 * Mp + M) -
      0.00017 * sen(Om)
    const W =
      0.00306 - 0.00038 * E * cos(M) + 0.00026 * cos(Mp) - 0.00002 * cos(Mp - M) + 0.00002 * cos(Mp + M) +
      0.00002 * cos(2 * F)
    jde += fracao === 0.25 ? W : -W
  }
  return jde
}

const FASES: Fase[] = ['nova', 'crescente', 'cheia', 'minguante']
const dois = (n: number) => String(n).padStart(2, '0')

/** Dia (horário de Brasília, UTC−3) de uma data juliana. */
function diaEmBrasilia(jd: number): string {
  const d = new Date((jd - 2440587.5) * 86_400_000 - 3 * 3_600_000)
  return `${d.getUTCFullYear()}-${dois(d.getUTCMonth() + 1)}-${dois(d.getUTCDate())}`
}

const cache = new Map<string, FaseDaLua[]>()

/** Fases que caem no mês (mes de 0 a 11), em ordem. Normalmente 4; às vezes 5. */
export function fasesDoMes(ano: number, mes: number): FaseDaLua[] {
  const chave = `${ano}-${mes}`
  const pronto = cache.get(chave)
  if (pronto) return pronto
  const prefixo = `${ano}-${dois(mes + 1)}-`
  const base = Math.floor((ano + (mes + 0.5) / 12 - 2000) * 12.3685)
  const lista: FaseDaLua[] = []
  for (let k = base - 2; k <= base + 2; k++) {
    FASES.forEach((fase, i) => {
      const dia = diaEmBrasilia(dataJuliana(k + i / 4))
      if (dia.startsWith(prefixo)) lista.push({ fase, dia })
    })
  }
  lista.sort((a, b) => a.dia.localeCompare(b.dia))
  cache.set(chave, lista)
  return lista
}
