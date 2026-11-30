import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { IconeCalendario } from '../../components/icones/Icones'
import { IlustracaoCalendarioRelogio } from '../../components/icones/Ilustracoes'
import { listarLembretesClientes, obterAgenda, type AgendaItem, type LembreteCliente } from '../../services/api'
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

/** Uma linha: amarelo = lembrete da pessoa (Contas pessoais); laranja = lembrete de um cliente. */
type Linha = { chave: string; data: string; texto: string; detalhe?: string; para: string; cor: 'amarelo' | 'laranja' }

/**
 * Quadro "Datas e Lembretes" da tela inicial, ao lado das mensagens de hoje: tudo o que foi marcado nos calendários,
 * de hoje em diante e por data — os lembretes da pessoa (Contas pessoais e Calendário, em amarelo) e os lembretes
 * dos clientes (em laranja), com as mesmas cores da legenda do calendário. Clicar leva à página de onde a linha veio.
 */
export default function DatasLembretes() {
  const { sessao } = useErp()
  const verClientes = podeAcessar(sessao.usuario, CLIENTES)
  const [meus, setMeus] = useState<AgendaItem[] | null>(null)
  const [dosClientes, setDosClientes] = useState<LembreteCliente[] | null>(verClientes ? null : [])
  const [falhou, setFalhou] = useState(false)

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
          .filter((i) => i.data >= hoje)
          .map((i, n): Linha => {
            const valor = i.valor ?? i.valorTotal
            return {
              chave: i.id ?? `m${n}`,
              data: i.data,
              texto: i.descricao || '—',
              detalhe: valor != null ? formatarMoeda(valor) : undefined,
              para: '/app/contas-pessoais',
              cor: 'amarelo',
            }
          }),
        ...dosClientes!.map(
          (l, n): Linha => ({
            chave: `${l.clienteId}-${n}`,
            data: l.data,
            texto: l.texto,
            detalhe: l.cliente,
            para: `/app/clientes/${l.clienteId}`,
            cor: 'laranja',
          }),
        ),
      ].sort((a, b) => a.data.localeCompare(b.data))
    : []

  return (
    <section className="datas-lembretes quadro-inicio" aria-labelledby="datas-lembretes-titulo">
      <header className="quadro-topo">
        <h2 id="datas-lembretes-titulo">
          <IconeCalendario tamanho={26} />
          Datas e Lembretes
        </h2>
      </header>

      <div className="quadro-corpo">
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
              <li key={l.chave}>
                <Link to={l.para} className={l.data === hoje ? 'datas-lembretes-linha hoje' : 'datas-lembretes-linha'}>
                  <span className="datas-lembretes-data">
                    <span className={`datas-lembretes-cor ${l.cor}`} title={l.cor === 'amarelo' ? 'Seu lembrete' : 'Lembrete do cliente'} />
                    {l.data === hoje ? 'Hoje' : diaCurto(l.data)}
                  </span>
                  <span className="datas-lembretes-texto">
                    {l.texto}
                    {l.detalhe && <strong> · {l.detalhe}</strong>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
