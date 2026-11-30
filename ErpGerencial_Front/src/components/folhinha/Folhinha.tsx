import { feriado } from './feriados'
import { fasesDoMes, type Fase } from './lua'
import './folhinha.css'

export const MESES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
]
const SEMANA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']
const SEMANA_NOME = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']
const NOME_FASE: Record<Fase, string> = { nova: 'Nova', crescente: 'Cresc.', cheia: 'Cheia', minguante: 'Ming.' }
const NOME_FASE_LONGO: Record<Fase, string> = {
  nova: 'Lua nova',
  crescente: 'Quarto crescente',
  cheia: 'Lua cheia',
  minguante: 'Quarto minguante',
}

/**
 * Cor de um dia marcado (fundo do dia; o número fica legível por cima):
 * verde = mensagem programada para cliente; laranja = lembrete de cliente; amarelo = lembrete da pessoa.
 * Vermelho (número) = sábado, domingo e feriado.
 */
export type Marca = 'verde' | 'laranja' | 'amarelo'

/** Quando o dia tem mais de uma marca, o fundo fica com a primeira desta ordem e as outras viram pontinhos. */
const ORDEM_MARCAS: Marca[] = ['verde', 'laranja', 'amarelo']

const LEGENDA: { cor: Marca | 'vermelho'; texto: string }[] = [
  { cor: 'laranja', texto: 'Lembretes dos clientes' },
  { cor: 'amarelo', texto: 'Seus lembretes' },
  { cor: 'vermelho', texto: 'Fins de semana e feriados' },
  { cor: 'verde', texto: 'Mensagens programadas' },
]

const dois = (n: number) => String(n).padStart(2, '0')
export const paraDia = (ano: number, mes: number, dia: number) => `${ano}-${dois(mes + 1)}-${dois(dia)}`

export const hojeIso = () => {
  const d = new Date()
  return paraDia(d.getFullYear(), d.getMonth(), d.getDate())
}

/** Seta desenhada (o caractere ‹ › fica baixo no botão, preso à linha de base da fonte). */
const Seta = ({ direcao }: { direcao: 'esquerda' | 'direita' }) => (
  <svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true">
    <path
      d={direcao === 'esquerda' ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'}
      fill="none"
      stroke="currentColor"
      strokeWidth="3.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
)

/** Desenho da fase da lua (como na folhinha impressa). */
function IconeLua({ fase }: { fase: Fase }) {
  return (
    <svg viewBox="0 0 24 24" width="1.6em" height="1.6em" aria-hidden="true" className="folhinha-lua-icone">
      {fase === 'nova' && <circle cx="12" cy="12" r="9" fill="#a9b1b6" stroke="#3b444a" strokeWidth="1.5" />}
      {fase === 'cheia' && <circle cx="12" cy="12" r="9" fill="#fff" stroke="#3b444a" strokeWidth="1.5" />}
      {fase === 'crescente' && (
        <path d="M14 3.5a9 9 0 1 0 0 17a7 7 0 1 1 0-17z" fill="none" stroke="#3b444a" strokeWidth="1.5" strokeLinejoin="round" />
      )}
      {fase === 'minguante' && (
        <path d="M10 3.5a9 9 0 1 1 0 17a7 7 0 1 0 0-17z" fill="none" stroke="#3b444a" strokeWidth="1.5" strokeLinejoin="round" />
      )}
    </svg>
  )
}

type Props = {
  /** Mês mostrado (mes de 0 a 11). */
  ano: number
  mes: number
  onMudarMes: (passo: -1 | 1) => void
  podeVoltar?: boolean
  podeAvancar?: boolean
  /** Dia escolhido (fundo azul). */
  selecionado?: string
  /** Marcas do dia (cores): verde, laranja e amarelo (ver Marca). */
  marcas?: (dia: string) => Marca[]
  /** Texto a mais para o leitor de tela (ex.: "envio automático"). */
  rotuloDia?: (dia: string) => string | false | undefined | null
  /** Texto curto embaixo do número (ex.: a descrição anotada no dia). */
  legendaDia?: (dia: string) => string | false | undefined | null
  /** Dias que não dá para clicar (ex.: os que já passaram). */
  desligado?: (dia: string) => boolean
  onDia: (dia: string) => void
  /** Página própria do calendário: tudo maior. */
  grande?: boolean
  /** Lista dos feriados do mês embaixo das fases da lua. */
  listarFeriados?: boolean
  /** Legenda das cores embaixo do calendário. */
  legenda?: boolean
  id?: string
  className?: string
}

/** Uma casa da grade: um dia do mês, um dia do mês vizinho (cinza) ou dois dias juntos ("24/31"). */
type Casa =
  | { tipo: 'dia'; dia: number }
  | { tipo: 'vizinho'; dia: number }
  | { tipo: 'duplo'; cima: number; baixo: number }

/**
 * Calendário no visual de folhinha de parede: mês e ano numa faixa azul, números grandes, domingos, sábados e
 * feriados em vermelho, os dias dos meses vizinhos em cinza, a 6ª semana junto da 5ª ("24/31") e as fases da lua
 * embaixo. Usado no cadastro do cliente (envio automático e lembretes) e em Contas pessoais e Calendário.
 */
export default function Folhinha({
  ano,
  mes,
  onMudarMes,
  podeVoltar = true,
  podeAvancar = true,
  selecionado,
  marcas,
  rotuloDia,
  legendaDia,
  desligado,
  onDia,
  grande,
  listarFeriados,
  legenda: mostrarLegenda,
  id,
  className,
}: Props) {
  const hoje = hojeIso()
  const primeiroDia = new Date(ano, mes, 1).getDay()
  const diasNoMes = new Date(ano, mes + 1, 0).getDate()
  const diasMesAnterior = new Date(ano, mes, 0).getDate()

  // Grade de 5 semanas: a 6ª (quando existe) entra junto na 5ª, como na folhinha impressa ("24/31")
  const casas: Casa[] = []
  for (let i = 0; i < 35; i++) {
    const n = i - primeiroDia + 1
    const baixo = n + 7
    if (n < 1) casas.push({ tipo: 'vizinho', dia: diasMesAnterior + n })
    else if (n > diasNoMes) casas.push({ tipo: 'vizinho', dia: n - diasNoMes })
    else if (i >= 28 && baixo <= diasNoMes) casas.push({ tipo: 'duplo', cima: n, baixo })
    else casas.push({ tipo: 'dia', dia: n })
  }

  const fases = fasesDoMes(ano, mes)
  const feriados = listarFeriados
    ? Array.from({ length: diasNoMes }, (_, i) => ({ n: i + 1, nome: feriado(paraDia(ano, mes, i + 1)) })).filter((f) => f.nome)
    : []

  const botaoDia = (n: number, coluna: number, extra?: string) => {
    const d = paraDia(ano, mes, n)
    const nomeFeriado = feriado(d)
    const vermelho = coluna === 0 || coluna === 6 || !!nomeFeriado
    const doDia = marcas?.(d) ?? []
    const ordenadas = ORDEM_MARCAS.filter((m) => doDia.includes(m))
    const principal = ordenadas[0]
    const classe = [
      'folhinha-dia',
      extra,
      vermelho && 'vermelho',
      principal && `fundo-${principal}`,
      d === selecionado && 'selecionado',
      d === hoje && 'hoje',
    ]
      .filter(Boolean)
      .join(' ')
    const legenda = legendaDia?.(d) || null
    const rotulo = rotuloDia?.(d) || null
    const extras = [nomeFeriado && `feriado: ${nomeFeriado}`, rotulo, legenda].filter(Boolean)
    const dica = [nomeFeriado && `Feriado: ${nomeFeriado}`, rotulo, legenda].filter(Boolean).join(' · ')
    return (
      <button
        key={d}
        type="button"
        className={legenda ? `${classe} com-legenda` : classe}
        disabled={desligado?.(d)}
        aria-pressed={d === selecionado}
        title={dica || undefined}
        aria-label={`${n} de ${MESES[mes]}${extras.length ? `, ${extras.join(', ')}` : ''}`}
        onClick={() => onDia(d)}
      >
        <span className="folhinha-numero">{n}</span>
        {legenda && (
          <small className="folhinha-legenda" aria-hidden="true">
            {legenda}
          </small>
        )}
        {/* Outras marcas do mesmo dia: um pontinho de cada cor */}
        {ordenadas.length > 1 && (
          <span className="folhinha-pontos" aria-hidden="true">
            {ordenadas.slice(1).map((m) => (
              <span key={m} className={`ponto-${m}`} />
            ))}
          </span>
        )}
      </button>
    )
  }

  return (
    <div id={id} className={['folhinha', grande && 'grande', className].filter(Boolean).join(' ')}>
      {/* Faixa azul: mês e ano, com as setas para trocar de mês */}
      <div className="folhinha-topo">
        <button type="button" onClick={() => onMudarMes(-1)} disabled={!podeVoltar} aria-label="Mês anterior">
          <Seta direcao="esquerda" />
        </button>
        <strong className="folhinha-titulo" aria-live="polite">
          <span className="folhinha-mes">{MESES[mes]}</span>
          <span className="folhinha-ano">{ano}</span>
        </strong>
        <button type="button" onClick={() => onMudarMes(1)} disabled={!podeAvancar} aria-label="Próximo mês">
          <Seta direcao="direita" />
        </button>
      </div>

      <div className="folhinha-grade" role="grid" aria-label={`${MESES[mes]} de ${ano}`}>
        {SEMANA.map((s, i) => (
          <span
            key={i}
            className={i === 0 || i === 6 ? 'folhinha-semana vermelho' : 'folhinha-semana'}
            title={SEMANA_NOME[i]}
            aria-hidden="true"
          >
            {s}
          </span>
        ))}
        {casas.map((c, i) => {
          const coluna = i % 7
          if (c.tipo === 'vizinho')
            return (
              <span key={`v${i}`} className="folhinha-vizinho" aria-hidden="true">
                {c.dia}
              </span>
            )
          if (c.tipo === 'duplo')
            return (
              <span key={`d${i}`} className="folhinha-duplo">
                {botaoDia(c.cima, coluna, 'cima')}
                {botaoDia(c.baixo, coluna, 'baixo')}
              </span>
            )
          return botaoDia(c.dia, coluna)
        })}
      </div>

      {/* Fases da lua do mês, como no rodapé da folhinha */}
      <ul className="folhinha-luas" aria-label="Fases da lua">
        {fases.map((f) => (
          <li key={f.dia + f.fase} title={`${NOME_FASE_LONGO[f.fase]}: dia ${Number(f.dia.slice(8))}`}>
            <IconeLua fase={f.fase} />
            <span>
              <strong>{f.dia.slice(8)}</strong>
              <small>{NOME_FASE[f.fase]}</small>
            </span>
          </li>
        ))}
      </ul>

      {/* Legenda das cores */}
      {mostrarLegenda && (
        <ul className="folhinha-legenda-cores" aria-label="Legenda das cores">
          {LEGENDA.map((l) => (
            <li key={l.cor}>
              <span className={`folhinha-cor ${l.cor}`} aria-hidden="true" />
              {l.texto}
            </li>
          ))}
        </ul>
      )}

      {feriados.length > 0 && (
        <ul className="folhinha-feriados" aria-label="Feriados do mês">
          {feriados.map((f) => (
            <li key={f.n}>
              <strong>{dois(f.n)}</strong> – {f.nome}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
