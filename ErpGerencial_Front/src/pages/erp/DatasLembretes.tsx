import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { IconeCalendario } from '../../components/icones/Icones'
import { IlustracaoCalendarioRelogio } from '../../components/icones/Ilustracoes'
import {
  excluirLembreteCliente,
  listarLembretesClientes,
  mensagemDe,
  obterAgenda,
  salvarAgendaItens,
  type AgendaItem,
  type LembreteCliente,
} from '../../services/api'
import { formatarMoeda } from '../../utils/validacao'
import { useErp } from './contexto'
import { MODULOS, podeAcessar } from './modulos'

const CLIENTES = MODULOS.find((m) => m.id === 'clientes')!

const dois = (n: number) => String(n).padStart(2, '0')
const hojeIso = () => {
  const d = new Date()
  return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`
}
/** "2026-12-14" → "14/12" (com o ano quando não é o atual). */
const diaCurto = (iso: string) => {
  const [a, m, d] = iso.split('-')
  return Number(a) === new Date().getFullYear() ? `${d}/${m}` : `${d}/${m}/${a!.slice(2)}`
}

/** Uma linha: lembrete da pessoa (Contas pessoais) ou de um cliente — todos "Lembretes", em azul. */
type Linha = {
  /** "m:<id>" (da pessoa) ou "c:<id>" (de cliente): usado para marcar e excluir. */
  chave: string
  data: string
  texto: string
  detalhe?: string
  para: string
}

/**
 * Quadro "Datas e Lembretes" da tela inicial, ao lado das mensagens de hoje: tudo o que foi marcado nos calendários,
 * de hoje em diante e por data — os lembretes da pessoa (Contas pessoais e Calendário) e os dos clientes, juntos
 * como "Lembretes", em azul como na legenda do calendário. Clicar leva à página de onde a linha veio.
 * A caixinha no canto direito de cada linha, com "Excluir", apaga o lembrete de verdade: ele some também dos
 * calendários (o do cliente e o de Contas pessoais).
 */
export default function DatasLembretes() {
  const { sessao } = useErp()
  const verClientes = podeAcessar(sessao.usuario, CLIENTES)
  const [meus, setMeus] = useState<AgendaItem[] | null>(null)
  const [dosClientes, setDosClientes] = useState<LembreteCliente[] | null>(verClientes ? null : [])
  const [falhou, setFalhou] = useState(false)
  const [marcados, setMarcados] = useState<Set<string>>(new Set())
  const [excluindo, setExcluindo] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  useEffect(() => {
    let ativo = true
    obterAgenda(sessao.token)
      .then((a) => ativo && setMeus(a.itens))
      .catch(() => ativo && setFalhou(true))
    if (verClientes)
      listarLembretesClientes(sessao.token)
        .then((l) => ativo && setDosClientes(l))
        .catch(() => ativo && setDosClientes([]))
    return () => {
      ativo = false
    }
  }, [sessao.token, verClientes])

  const hoje = hojeIso()
  const carregado = meus !== null && dosClientes !== null
  const linhas: Linha[] = carregado
    ? [
        ...meus!
          .filter((i) => i.data >= hoje && i.id)
          .map((i): Linha => {
            const valor = i.valor ?? i.valorTotal
            return {
              chave: `m:${i.id}`,
              data: i.data,
              texto: i.descricao || '—',
              detalhe: valor != null ? formatarMoeda(valor) : undefined,
              para: '/app/contas-pessoais',
            }
          }),
        ...dosClientes!.map(
          (l): Linha => ({
            chave: `c:${l.id}`,
            data: l.data,
            texto: l.texto,
            detalhe: l.cliente,
            para: `/app/clientes/${l.clienteId}`,
          }),
        ),
      ].sort((a, b) => a.data.localeCompare(b.data))
    : []

  const marcar = (chave: string, sim: boolean) =>
    setMarcados((atual) => {
      const novo = new Set(atual)
      if (sim) novo.add(chave)
      else novo.delete(chave)
      return novo
    })

  /** Apaga de verdade os marcados: os da pessoa saem da agenda; os de cliente saem do cadastro do cliente. */
  const excluir = async () => {
    const n = marcados.size
    if (!window.confirm(`Excluir ${n === 1 ? 'este lembrete' : `estes ${n} lembretes`}? Ele${n === 1 ? '' : 's'} também sai${n === 1 ? '' : 'em'} do calendário.`))
      return
    setExcluindo(true)
    setErro(null)
    const meusMarcados = new Set([...marcados].filter((c) => c.startsWith('m:')).map((c) => c.slice(2)))
    const deClientes = [...marcados].filter((c) => c.startsWith('c:')).map((c) => c.slice(2))
    try {
      if (meusMarcados.size > 0 && meus) {
        const restantes = meus.filter((i) => !i.id || !meusMarcados.has(i.id))
        setMeus(await salvarAgendaItens(sessao.token, restantes))
      }
      for (const id of deClientes) await excluirLembreteCliente(sessao.token, id)
      if (deClientes.length) setDosClientes((atual) => (atual ?? []).filter((l) => !deClientes.includes(l.id)))
      setMarcados(new Set())
    } catch (e) {
      setErro(`Não foi possível excluir: ${mensagemDe(e)}`)
      // Recarrega o que ficou de verdade
      obterAgenda(sessao.token).then((a) => setMeus(a.itens)).catch(() => {})
      if (verClientes) listarLembretesClientes(sessao.token).then(setDosClientes).catch(() => {})
    } finally {
      setExcluindo(false)
    }
  }

  return (
    <section className="datas-lembretes quadro-inicio" aria-labelledby="datas-lembretes-titulo">
      <header className="quadro-topo">
        <h2 id="datas-lembretes-titulo">
          <IconeCalendario tamanho={26} />
          Datas e Lembretes
        </h2>
        {marcados.size > 0 && (
          <button type="button" className="quadro-topo-botao perigo" onClick={() => void excluir()} disabled={excluindo}>
            {excluindo ? 'Excluindo...' : `Excluir (${marcados.size})`}
          </button>
        )}
      </header>

      <div className="quadro-corpo">
        {erro && (
          <p className="datas-lembretes-erro" role="alert">
            {erro}
          </p>
        )}
        {!carregado && !falhou && <p className="mensagens-hoje-vazio">Carregando...</p>}
        {!carregado && falhou && <p className="mensagens-hoje-vazio">Não foi possível carregar.</p>}
        {carregado && linhas.length === 0 && (
          <div className="quadro-vazio coluna">
            <IlustracaoCalendarioRelogio tamanho={96} />
            <p>Nenhum registro encontrado.</p>
          </div>
        )}
        {linhas.length > 0 && (
          <ul className="datas-lembretes-lista">
            {linhas.map((l) => (
              <li key={l.chave} className={marcados.has(l.chave) ? 'marcado' : undefined}>
                <Link to={l.para} className={l.data === hoje ? 'datas-lembretes-linha hoje' : 'datas-lembretes-linha'}>
                  <span className="datas-lembretes-data">
                    <span className="datas-lembretes-cor azul" title="Lembrete" />
                    {l.data === hoje ? 'Hoje' : diaCurto(l.data)}
                  </span>
                  <span className="datas-lembretes-texto">
                    {l.texto}
                    {l.detalhe && <strong> · {l.detalhe}</strong>}
                  </span>
                </Link>
                {/* Canto direito: marcar para excluir (apaga o lembrete e tira do calendário) */}
                <input
                  type="checkbox"
                  className="quadro-marcar"
                  checked={marcados.has(l.chave)}
                  onChange={(e) => marcar(l.chave, e.target.checked)}
                  aria-label={`Marcar o lembrete ${l.texto} para excluir`}
                  title="Marcar para excluir"
                />
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
