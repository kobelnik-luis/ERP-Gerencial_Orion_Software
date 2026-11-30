import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { IconeAviaoPapel } from '../../components/icones/Icones'
import { IlustracaoConversa } from '../../components/icones/Ilustracoes'
import { listarMensagensHoje, type MensagemHoje } from '../../services/api'
import { formatarTelefone } from '../../utils/validacao'
import { linkWhatsapp } from '../../utils/whatsapp'
import { useErp } from './contexto'

/** A lista se atualiza sozinha a cada minuto (o envio automático confere a cada minuto). */
const ATUALIZAR_MS = 60_000

const SITUACAO: Record<MensagemHoje['situacao'], { rotulo: string; classe: string }> = {
  enviada: { rotulo: '✅ Enviada', classe: 'ok' },
  teste: { rotulo: '🧪 Teste', classe: 'neutra' },
  erro: { rotulo: '⚠️ Não saiu', classe: 'erro' },
  agendada: { rotulo: '⏰ Em aguardo', classe: 'agendada' },
}

/** Horário de hoje; mensagem atrasada (marcada para outro dia, ainda na fila): o dia em que estava marcada. */
const hora = (iso: string) => {
  const data = new Date(iso)
  return data.toDateString() === new Date().toDateString()
    ? data.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
    : data.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
}

/** Identifica o card de uma mensagem (o mesmo cliente e horário continuam escondidos se a situação mudar). */
const chaveDo = (m: MensagemHoje) => `${m.clienteId}|${m.horario}`

/** Cards tirados da tela inicial: guardados neste navegador, por pessoa e por dia (amanhã a lista recomeça). */
const chaveOcultos = (usuarioId: string) => {
  const d = new Date()
  return `orion:mensagens-ocultas:${usuarioId}:${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
}

function lerOcultos(usuarioId: string): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(chaveOcultos(usuarioId)) ?? '[]') as string[])
  } catch {
    return new Set()
  }
}

function salvarOcultos(usuarioId: string, ocultos: Set<string>) {
  try {
    localStorage.setItem(chaveOcultos(usuarioId), JSON.stringify([...ocultos]))
  } catch {
    // Sem como guardar (navegação anônima): some só até recarregar a página
  }
}

/**
 * Mini tela da tela inicial: as mensagens automáticas de hoje (programadas para hoje, enviadas hoje e as atrasadas
 * ainda na fila), uma linha por cliente, em ordem de horário (amanhã a lista recomeça). Clicar no nome abre o cliente.
 * A caixinha no canto direito de cada card, com "Excluir da tela", tira o card só desta tela: a mensagem automática
 * do cliente continua saindo normalmente e o histórico dele não muda.
 */
export default function MensagensHoje() {
  const { sessao } = useErp()
  const usuarioId = sessao.usuario.id
  const [todas, setLista] = useState<MensagemHoje[] | null>(null)
  const [falhou, setFalhou] = useState(false)
  const [ocultos, setOcultos] = useState(() => lerOcultos(usuarioId))
  const [marcados, setMarcados] = useState<Set<string>>(new Set())
  const lista = todas && todas.filter((m) => !ocultos.has(chaveDo(m)))

  const marcar = (chave: string, sim: boolean) =>
    setMarcados((atual) => {
      const novo = new Set(atual)
      if (sim) novo.add(chave)
      else novo.delete(chave)
      return novo
    })

  const excluirDaTela = () => {
    const novos = new Set([...ocultos, ...marcados])
    salvarOcultos(usuarioId, novos)
    setOcultos(novos)
    setMarcados(new Set())
  }

  useEffect(() => {
    let ativo = true
    const carregar = () =>
      listarMensagensHoje(sessao.token)
        .then((l) => {
          if (!ativo) return
          setLista(l)
          setFalhou(false)
        })
        .catch(() => ativo && setFalhou(true))
    void carregar()
    const id = window.setInterval(() => void carregar(), ATUALIZAR_MS)
    return () => {
      ativo = false
      window.clearInterval(id)
    }
  }, [sessao.token])

  const conta = (s: MensagemHoje['situacao']) => lista?.filter((m) => m.situacao === s).length ?? 0
  const enviadas = conta('enviada') + conta('teste')
  const agendadas = conta('agendada')
  const erros = conta('erro')
  // Recapitulação ao ligar: as que eram de dias em que o Órion estava fechado
  const atrasadas = lista?.filter((m) => m.atrasada) ?? []
  const atrasadasNaFila = atrasadas.filter((m) => m.situacao === 'agendada').length

  return (
    <section className="mensagens-hoje quadro-inicio" aria-labelledby="mensagens-hoje-titulo">
      <header className="mensagens-hoje-topo quadro-topo">
        <h2 id="mensagens-hoje-titulo">
          <img src="/imgs/whatsapp.png" alt="" aria-hidden="true" />
          Mensagens automáticas de hoje
        </h2>
        {lista && lista.length > 0 && (
          <p className="mensagens-hoje-resumo">
            <span>{enviadas} enviadas</span>
            <span>{agendadas} para enviar</span>
            {erros > 0 && <span className="erro">{erros} não saíram</span>}
            {atrasadas.length > 0 && <span className="atrasada">{atrasadas.length} atrasadas</span>}
          </p>
        )}
        {marcados.size > 0 ? (
          <button
            type="button"
            className="quadro-topo-botao"
            onClick={excluirDaTela}
            title="Tira os cards marcados só da tela inicial (as mensagens continuam saindo)"
          >
            Excluir da tela ({marcados.size})
          </button>
        ) : (
          <span className="quadro-topo-icone" aria-hidden="true">
            <IconeAviaoPapel tamanho={26} />
          </span>
        )}
      </header>

      <div className="quadro-corpo">

      {atrasadas.length > 0 && (
        <p className="mensagens-hoje-recapitulacao" role="status">
          <span aria-hidden="true">⏱</span>
          {atrasadas.length === 1 ? '1 mensagem ficou' : `${atrasadas.length} mensagens ficaram`} para trás enquanto o
          Órion estava fechado.{' '}
          {atrasadasNaFila > 0
            ? `${atrasadasNaFila === 1 ? 'Ela está saindo' : `${atrasadasNaFila} estão saindo`} agora, uma de cada vez.`
            : 'Já foram enviadas ao ligar.'}
        </p>
      )}

      {!lista && !falhou && <p className="mensagens-hoje-vazio">Carregando...</p>}
      {falhou && !lista && <p className="mensagens-hoje-vazio">Não foi possível carregar as mensagens de hoje.</p>}
      {lista && lista.length === 0 && (
        <div className="quadro-vazio">
          <IlustracaoConversa tamanho={118} />
          <span className="quadro-vazio-traco" aria-hidden="true" />
          <p>Nenhuma mensagem automática para hoje.</p>
        </div>
      )}

      {lista && lista.length > 0 && (
        <ul className="mensagens-hoje-lista">
          {lista.map((m, i) => {
            const s = SITUACAO[m.situacao]
            const chave = chaveDo(m)
            return (
              <li key={`${chave}-${i}`} title={m.erro ?? undefined} className={marcados.has(chave) ? 'marcado' : undefined}>
                {/* Abre a conversa com o cliente no WhatsApp (Web ou aplicativo) para mandar a mensagem por conta própria */}
                <a
                  className="mensagens-hoje-whatsapp"
                  href={linkWhatsapp(m.celular) ?? undefined}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={`Abrir conversa no WhatsApp com ${m.nome}`}
                  aria-label={`Abrir conversa no WhatsApp com ${m.nome}`}
                >
                  <img src="/imgs/whatsapp.png" alt="" aria-hidden="true" />
                </a>
                <time className="mensagens-hoje-hora">{hora(m.horario)}</time>
                <Link to={`/app/clientes/${m.clienteId}`} className="mensagens-hoje-nome">
                  {m.nome}
                  {m.enviadas > 1 && <small> · {m.enviadas} enviadas hoje</small>}
                </Link>
                <span className="mensagens-hoje-celular">{formatarTelefone(m.celular)}</span>
                <span className="mensagens-hoje-fim">
                  {m.atrasada && (
                    <span className="mensagens-hoje-atrasada" title="Era de um dia em que o Órion estava fechado">
                      Atrasada
                    </span>
                  )}
                  <span className={`mensagens-hoje-situacao ${s.classe}`}>{s.rotulo}</span>
                </span>
                {/* Canto direito: marcar para tirar da tela inicial (não para a mensagem automática do cliente) */}
                <input
                  type="checkbox"
                  className="quadro-marcar"
                  checked={marcados.has(chave)}
                  onChange={(e) => marcar(chave, e.target.checked)}
                  aria-label={`Marcar ${m.nome} para tirar da tela inicial`}
                  title="Marcar para tirar da tela inicial (a mensagem continua saindo)"
                />
              </li>
            )
          })}
        </ul>
      )}
      </div>
    </section>
  )
}
