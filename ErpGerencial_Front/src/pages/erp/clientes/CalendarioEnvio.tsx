import { useEffect, useRef, useState } from 'react'
import { feriado } from '../../../components/folhinha/feriados'
import Folhinha, { hojeIso, type Marca } from '../../../components/folhinha/Folhinha'
import { IconeLixeira } from '../../../components/icones/Icones'
import { obterAgenda, type Lembrete } from '../../../services/api'
import { useErp } from '../contexto'

/** Linhas do quadro de lembretes embaixo do calendário (mínimo; cresce quando há mais). */
const LINHAS_QUADRO = 3
const LEMBRETE_MAXIMO = 200

const dois = (n: number) => String(n).padStart(2, '0')

/** "2026-12-14" → "segunda-feira, 14 de dezembro de 2026" */
const diaPorExtenso = (dia: string) => {
  const [a, m, d] = dia.split('-').map(Number)
  return new Date(a!, m! - 1, d!).toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

/** Sino do lembrete. */
const IconeSino = ({ tamanho = 44 }: { tamanho?: number }) => (
  <svg viewBox="0 0 24 24" width={tamanho} height={tamanho} aria-hidden="true" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z" />
    <path d="M10 20.5a2 2 0 0 0 4 0" />
    <path d="M12 3V2" />
  </svg>
)

/** Abre e fecha um <dialog> como janela por cima da tela. */
function useJanela(aberta: boolean) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (aberta && !d.open) d.showModal()
    else if (!aberta && d.open) d.close()
  }, [aberta])
  return ref
}

type Props = {
  id: string
  /** Dia escolhido para o próximo envio ("2026-12-14") ou vazio. */
  dia: string
  /** Horário do envio ("08:00"), para o quadro. */
  hora: string
  /** Envios já agendados (o escolhido e os seguintes): número verde no calendário. */
  agendados: string[]
  /** Lembretes do cliente: número azul no calendário e uma linha no quadro. */
  lembretes: Lembrete[]
  onEscolher: (dia: string) => void
  onLembretes: (lembretes: Lembrete[]) => void
  /** Até quantos meses à frente dá para navegar. */
  mesesMaximo: number
  erro?: string
}

/** Linha do quadro: feriado (vermelho), lembrete (azul) ou envio automático (verde). */
type Linha =
  | { tipo: 'feriado'; dias: number[]; texto: string }
  | { tipo: 'lembrete'; dias: number[]; texto: string; indice: number }
  | { tipo: 'envio'; dias: number[]; texto: string }

/**
 * Calendário do mês no visual de folhinha de parede. Clicar num dia abre uma janela com duas opções: marcar o envio
 * da mensagem automática nesse dia ou adicionar um lembrete (que abre outra janela para digitar).
 * Números: verde = envio automático, azul = lembrete, vermelho = domingo ou feriado.
 * Embaixo, o quadro "Lembretes" lista os feriados, os lembretes e os envios do mês.
 */
export default function CalendarioEnvio({ id, dia, hora, agendados, lembretes, onEscolher, onLembretes, mesesMaximo, erro }: Props) {
  const { sessao } = useErp()
  const agora = new Date()
  const hoje = hojeIso()
  // Lembretes da própria pessoa (Contas pessoais e Calendário): dias em amarelo
  const [meusDias, setMeusDias] = useState<Set<string>>(new Set())

  useEffect(() => {
    let ativo = true
    obterAgenda(sessao.token)
      .then((a) => ativo && setMeusDias(new Set(a.itens.map((i) => i.data))))
      .catch(() => {})
    return () => {
      ativo = false
    }
  }, [sessao.token])
  // Mês mostrado: o do dia escolhido ou o atual
  const [visto, setVisto] = useState(() => {
    const [a, m] = (dia || hoje).split('-').map(Number)
    return { ano: a!, mes: m! - 1 }
  })
  // Janela das opções do dia e janela de digitar o lembrete
  const [diaAberto, setDiaAberto] = useState<string | null>(null)
  const [escrevendo, setEscrevendo] = useState<string | null>(null)
  const [texto, setTexto] = useState('')
  const janelaDia = useJanela(diaAberto !== null)
  const janelaTexto = useJanela(escrevendo !== null)
  const campoTexto = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (escrevendo) campoTexto.current?.focus()
  }, [escrevendo])

  const indice = (visto.ano - agora.getFullYear()) * 12 + visto.mes - agora.getMonth()
  const mudarMes = (passo: number) =>
    setVisto(({ ano, mes }) => {
      const d = new Date(ano, mes + passo, 1)
      return { ano: d.getFullYear(), mes: d.getMonth() }
    })

  const diasNoMes = new Date(visto.ano, visto.mes + 1, 0).getDate()
  const envios = new Set(agendados)
  const comLembrete = new Set(lembretes.map((l) => l.data))

  // Quadro do mês: feriados, lembretes e os envios automáticos (todos os dias de envio numa linha só)
  const prefixo = `${visto.ano}-${dois(visto.mes + 1)}-`
  const diaDoMes = (d: string) => Number(d.slice(8))
  const linhas: Linha[] = []
  for (let n = 1; n <= diasNoMes; n++) {
    const nome = feriado(prefixo + dois(n))
    if (nome) linhas.push({ tipo: 'feriado', dias: [n], texto: nome })
  }
  lembretes.forEach((l, i) => {
    if (l.data.startsWith(prefixo)) linhas.push({ tipo: 'lembrete', dias: [diaDoMes(l.data)], texto: l.texto, indice: i })
  })
  const diasEnvio = agendados.filter((d) => d.startsWith(prefixo)).map(diaDoMes).sort((a, b) => a - b)
  if (diasEnvio.length)
    linhas.push({ tipo: 'envio', dias: diasEnvio, texto: `Mensagem automática${hora ? ` às ${hora}` : ''}` })
  linhas.sort((a, b) => a.dias[0]! - b.dias[0]!)

  const removerLembrete = (i: number) => onLembretes(lembretes.filter((_, j) => j !== i))

  const abrirLembrete = () => {
    setEscrevendo(diaAberto)
    setDiaAberto(null)
    setTexto('')
  }

  const salvarLembrete = () => {
    const limpo = texto.trim()
    if (!limpo || !escrevendo) return
    onLembretes([...lembretes, { data: escrevendo, texto: limpo }])
    setEscrevendo(null)
  }

  const lembretesDoDia = diaAberto ? lembretes.map((l, i) => ({ ...l, i })).filter((l) => l.data === diaAberto) : []
  const feriadoDoDia = diaAberto ? feriado(diaAberto) : undefined

  return (
    <div id={id} className={erro ? 'calendario com-erro' : 'calendario'} tabIndex={-1} aria-describedby={erro ? `${id}-erro` : undefined}>
      {/* Folhinha: faixa azul com o mês; domingos, sábados e feriados em vermelho; o dia clicado em azul.
          Envio automático: número verde; lembrete: número azul. Dias que já passaram ficam apagados. */}
      <Folhinha
        ano={visto.ano}
        mes={visto.mes}
        onMudarMes={mudarMes}
        podeVoltar={indice > 0}
        podeAvancar={indice < mesesMaximo}
        selecionado={dia || undefined}
        legenda
        marcas={(d) =>
          [envios.has(d) && 'verde', comLembrete.has(d) && 'laranja', meusDias.has(d) && 'amarelo'].filter(
            (m): m is Marca => !!m,
          )
        }
        rotuloDia={(d) =>
          [envios.has(d) && 'mensagem programada', comLembrete.has(d) && 'lembrete do cliente', meusDias.has(d) && 'seu lembrete']
            .filter(Boolean)
            .join(', ') || null
        }
        desligado={(d) => d < hoje}
        onDia={setDiaAberto}
      />

      {/* Quadro pautado (como o "Lembrete" da folhinha): feriados, lembretes e envios do mês */}
      <div className="calendario-feriados">
        <span className="calendario-feriados-titulo">Lembretes</span>
        <ul aria-label="Lembretes do mês">
          {Array.from({ length: Math.max(LINHAS_QUADRO, linhas.length) }, (_, i) => {
            const l = linhas[i]
            if (!l) return <li key={`v${i}`} aria-hidden="true" />
            const dias = l.dias.map(dois).join(', ')
            return (
              <li key={`${l.tipo}${i}`} className={l.tipo} title={`${dias} – ${l.texto}`}>
                <span className="calendario-linha-texto">
                  <strong>{dias}</strong> – {l.texto}
                </span>
                {l.tipo === 'lembrete' && (
                  <button
                    type="button"
                    className="calendario-linha-remover"
                    onClick={() => removerLembrete(l.indice)}
                    aria-label={`Remover o lembrete do dia ${dias}: ${l.texto}`}
                    title="Remover lembrete"
                  >
                    ×
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      </div>

      {erro && (
        <span id={`${id}-erro`} className="ficha-erro">
          {erro}
        </span>
      )}

      {/* Janela do dia: enviar a mensagem automática ou adicionar um lembrete. Esc, × ou clicar fora fecham */}
      <dialog
        ref={janelaDia}
        className="janela-envios janela-dia tema-clientes"
        aria-labelledby={`${id}-janela-dia`}
        onCancel={(e) => {
          e.preventDefault()
          setDiaAberto(null)
        }}
        onClick={(e) => e.target === janelaDia.current && setDiaAberto(null)}
      >
        <header className="janela-envios-topo">
          <div>
            <h2 id={`${id}-janela-dia`}>{diaAberto ? diaPorExtenso(diaAberto) : ''}</h2>
            <p>{feriadoDoDia ? `Feriado: ${feriadoDoDia}` : 'O que você quer marcar neste dia?'}</p>
          </div>
          <button type="button" className="janela-envios-fechar" onClick={() => setDiaAberto(null)} aria-label="Fechar">
            ×
          </button>
        </header>
        <div className="janela-envios-corpo">
          <div className="janela-foto-opcoes">
            <button
              type="button"
              className="janela-foto-opcao janela-dia-envio"
              disabled={diaAberto === dia}
              onClick={() => {
                onEscolher(diaAberto!)
                setDiaAberto(null)
              }}
            >
              <img src="/imgs/whatsapp.png" alt="" aria-hidden="true" width={44} height={44} />
              <strong>Enviar mensagem automática</strong>
              <span>{diaAberto === dia ? 'Este já é o dia do envio' : 'A mensagem do WhatsApp sai neste dia'}</span>
            </button>
            <button type="button" className="janela-foto-opcao janela-dia-lembrete" onClick={abrirLembrete}>
              <IconeSino />
              <strong>Adicionar lembrete</strong>
              <span>Anotar algo para lembrar neste dia</span>
            </button>
          </div>

          {lembretesDoDia.length > 0 && (
            <ul className="janela-dia-lembretes" aria-label="Lembretes deste dia">
              {lembretesDoDia.map((l) => (
                <li key={l.i}>
                  <IconeSino tamanho={20} />
                  <span>{l.texto}</span>
                  <button type="button" onClick={() => removerLembrete(l.i)} aria-label={`Remover o lembrete: ${l.texto}`} title="Remover lembrete">
                    <IconeLixeira tamanho={20} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </dialog>

      {/* Janela para digitar o lembrete */}
      <dialog
        ref={janelaTexto}
        className="janela-envios janela-lembrete tema-clientes"
        aria-labelledby={`${id}-janela-lembrete`}
        onCancel={(e) => {
          e.preventDefault()
          setEscrevendo(null)
        }}
        onClick={(e) => e.target === janelaTexto.current && setEscrevendo(null)}
      >
        <header className="janela-envios-topo">
          <div>
            <h2 id={`${id}-janela-lembrete`}>Novo lembrete</h2>
            <p>{escrevendo ? diaPorExtenso(escrevendo) : ''}</p>
          </div>
          <button type="button" className="janela-envios-fechar" onClick={() => setEscrevendo(null)} aria-label="Fechar">
            ×
          </button>
        </header>
        <div className="janela-envios-corpo">
          <label className="janela-lembrete-campo">
            <span>O que lembrar neste dia?</span>
            <textarea
              ref={campoTexto}
              value={texto}
              maxLength={LEMBRETE_MAXIMO}
              rows={5}
              placeholder="Ex.: Ligar para confirmar a troca do filtro"
              onChange={(e) => setTexto(e.target.value)}
            />
          </label>
          <p className="janela-lembrete-contagem">
            {texto.length}/{LEMBRETE_MAXIMO}
          </p>
          <div className="janela-lembrete-botoes">
            <button type="button" className="pagina-botao" onClick={salvarLembrete} disabled={!texto.trim()}>
              <IconeSino tamanho={20} />
              Salvar lembrete
            </button>
            <button type="button" className="pagina-botao neutro" onClick={() => setEscrevendo(null)}>
              Cancelar
            </button>
          </div>
        </div>
      </dialog>
    </div>
  )
}
