import { useEffect, useRef, useState, type MouseEvent } from 'react'
import Calculadora from '../../../components/calculadora/Calculadora'
import Folhinha, { hojeIso, MESES, type Marca } from '../../../components/folhinha/Folhinha'
import { IlustracaoCalendario } from '../../../components/icones/Ilustracoes'
import { useSessaoExpirada } from '../../../hooks/useSessaoExpirada'
import {
  listarEnviosProgramados,
  listarLembretesClientes,
  mensagemDe,
  obterAgenda,
  salvarAgendaItens,
  salvarRascunho,
  type AgendaItem,
  type EnvioProgramado,
  type LembreteCliente,
} from '../../../services/api'
import { formatarMoeda, mascaraMoeda, moedaParaNumero } from '../../../utils/validacao'
import AvisoPagina from '../AvisoPagina'
import { useErp } from '../contexto'
import FaixaPagina from '../FaixaPagina'
import { MODULOS, podeAcessar } from '../modulos'
import './contas.css'

const CLIENTES = MODULOS.find((m) => m.id === 'clientes')!

/** Linhas da tabela, no mínimo (as vazias ficam prontas para digitar, como numa folha pautada). */
const LINHAS_MINIMO = 10
/** Espera depois da última tecla para salvar sozinho. */
const ESPERA_SALVAR_MS = 700

/** Linha como está na tela: os valores ficam como foram digitados ("R$ 12,50"). */
type Linha = { chave: number; data: string; descricao: string; valor: string; valorTotal: string }

type Campo = 'descricao' | 'valor' | 'valorTotal'

type Situacao = 'salvo' | 'salvando' | 'pendente' | 'erro'

let proximaChave = 1

const dois = (n: number) => String(n).padStart(2, '0')
/** Linha com algo digitado (só a data não conta: não é salva). */
const preenchida = (l: Linha) =>
  l.descricao.trim() !== '' || moedaParaNumero(l.valor) !== null || moedaParaNumero(l.valorTotal) !== null

const paraLinha = (i: AgendaItem): Linha => ({
  chave: proximaChave++,
  data: i.data,
  descricao: i.descricao,
  valor: i.valor != null ? formatarMoeda(i.valor) : '',
  valorTotal: i.valorTotal != null ? formatarMoeda(i.valorTotal) : '',
})

const paraApi = (linhas: Linha[]): AgendaItem[] =>
  linhas.filter(preenchida).map((l) => ({
    data: l.data,
    descricao: l.descricao.trim(),
    valor: moedaParaNumero(l.valor),
    valorTotal: moedaParaNumero(l.valorTotal),
  }))

/** "2026-12-14" → "14/12/2026" */
const dataBr = (iso: string) => iso.split('-').reverse().join('/')

/** Clicar em qualquer parte do campo de data abre o seletor (não só no ícone). */
const abrirSeletor = (e: MouseEvent<HTMLInputElement>) => {
  try {
    e.currentTarget.showPicker()
  } catch {
    // Navegador sem showPicker: continua abrindo pelo ícone
  }
}

/**
 * Contas pessoais e Calendário (de cada pessoa): a folhinha do mês, a calculadora, a tabela de datas, descrições,
 * valores e valores totais (os dois digitados pela própria pessoa) e o bloco de notas "Rascunho". Os dias com
 * alguma linha ficam marcados no calendário, com a descrição embaixo do número, e aparecem em "Datas e lembretes"
 * na tela inicial. Tudo salva sozinho. Uma linha apagada por inteiro some da tabela.
 */
export default function ContasPessoaisPage() {
  const { sessao } = useErp()
  const sessaoExpirada = useSessaoExpirada()
  const hoje = hojeIso()
  const [visto, setVisto] = useState(() => ({ ano: new Date().getFullYear(), mes: new Date().getMonth() }))
  const [selecionado, setSelecionado] = useState(hoje)
  const [linhas, setLinhas] = useState<Linha[] | null>(null)
  const [rascunho, setRascunho] = useState('')
  const [erroCarregar, setErroCarregar] = useState<string | null>(null)
  const [situacao, setSituacao] = useState<Situacao>('salvo')
  const [situacaoRascunho, setSituacaoRascunho] = useState<Situacao>('salvo')
  const mexeu = useRef({ linhas: false, rascunho: false })
  // Do cadastro de clientes (quem pode ver clientes): lembretes (laranja) e mensagens programadas do mês (verde)
  const verClientes = podeAcessar(sessao.usuario, CLIENTES)
  const [lembretesClientes, setLembretesClientes] = useState<LembreteCliente[]>([])
  const [envios, setEnvios] = useState<EnvioProgramado[]>([])

  useEffect(() => {
    let ativo = true
    obterAgenda(sessao.token)
      .then((a) => {
        if (!ativo) return
        setLinhas(a.itens.map(paraLinha))
        setRascunho(a.rascunho)
      })
      .catch((e) => ativo && !sessaoExpirada(e) && setErroCarregar(mensagemDe(e)))
    return () => {
      ativo = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessao.token])

  useEffect(() => {
    if (!verClientes) return
    let ativo = true
    listarLembretesClientes(sessao.token)
      .then((l) => ativo && setLembretesClientes(l))
      .catch(() => {})
    return () => {
      ativo = false
    }
  }, [sessao.token, verClientes])

  // Mensagens programadas do mês mostrado no calendário
  useEffect(() => {
    if (!verClientes) return
    let ativo = true
    const ultimo = new Date(visto.ano, visto.mes + 1, 0).getDate()
    const mes = `${visto.ano}-${dois(visto.mes + 1)}`
    listarEnviosProgramados(sessao.token, `${mes}-01`, `${mes}-${dois(ultimo)}`)
      .then((l) => ativo && setEnvios(l))
      .catch(() => {})
    return () => {
      ativo = false
    }
  }, [sessao.token, verClientes, visto.ano, visto.mes])

  // Salva a tabela sozinho, um instante depois de parar de digitar
  useEffect(() => {
    if (!linhas || !mexeu.current.linhas) return
    setSituacao('pendente')
    const id = window.setTimeout(() => {
      setSituacao('salvando')
      salvarAgendaItens(sessao.token, paraApi(linhas))
        .then(() => setSituacao('salvo'))
        .catch((e) => !sessaoExpirada(e) && setSituacao('erro'))
    }, ESPERA_SALVAR_MS)
    return () => window.clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linhas, sessao.token])

  useEffect(() => {
    if (!mexeu.current.rascunho) return
    setSituacaoRascunho('pendente')
    const id = window.setTimeout(() => {
      setSituacaoRascunho('salvando')
      salvarRascunho(sessao.token, rascunho)
        .then(() => setSituacaoRascunho('salvo'))
        .catch((e) => !sessaoExpirada(e) && setSituacaoRascunho('erro'))
    }, ESPERA_SALVAR_MS)
    return () => window.clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rascunho, sessao.token])

  const prefixo = `${visto.ano}-${dois(visto.mes + 1)}-`
  // Linhas do mês mostrado no calendário, na ordem em que foram digitadas
  const doMes = (linhas ?? []).filter((l) => l.data.startsWith(prefixo))
  // Dias marcados no calendário, com as descrições (para escrever embaixo do número)
  const descricoes = new Map<string, string[]>()
  for (const l of linhas ?? []) {
    const lista = descricoes.get(l.data) ?? []
    if (l.descricao.trim()) lista.push(l.descricao.trim())
    descricoes.set(l.data, lista)
  }
  // Clientes por dia: lembretes (laranja) e mensagens programadas (verde), para as cores e a dica do dia
  const porDia = (lista: { data: string; texto: string }[]) => {
    const mapa = new Map<string, string[]>()
    for (const i of lista) mapa.set(i.data, [...(mapa.get(i.data) ?? []), i.texto])
    return mapa
  }
  const lembretesPorDia = porDia(lembretesClientes.map((l) => ({ data: l.data, texto: `${l.cliente}: ${l.texto}` })))
  const enviosPorDia = porDia(envios.map((e) => ({ data: e.data, texto: e.cliente })))

  // Data de uma linha nova digitada sem escolher a data: o dia clicado no calendário (ou o 1º do mês mostrado)
  const dataNova = selecionado.startsWith(prefixo) ? selecionado : hoje.startsWith(prefixo) ? hoje : `${prefixo}01`

  const mudarLinhas = (f: (atual: Linha[]) => Linha[]) => {
    mexeu.current.linhas = true
    setLinhas((atual) => f(atual ?? []))
  }

  /** Mostra no calendário o mês e o dia de uma data escolhida (a linha continua à vista na tabela). */
  const irPara = (data: string) => {
    const [a, m] = data.split('-').map(Number)
    setVisto({ ano: a!, mes: m! - 1 })
    setSelecionado(data)
  }

  /** Digitou numa linha: se ela ficou vazia por inteiro (sem descrição e sem valores), sai da tabela. */
  const mudarCampo = (chave: number, campo: Campo, valor: string) =>
    mudarLinhas((atual) =>
      atual.flatMap((l) => {
        if (l.chave !== chave) return [l]
        const nova = { ...l, [campo]: valor }
        return preenchida(nova) ? [nova] : []
      }),
    )

  const mudarData = (chave: number, data: string) => {
    if (!data) return
    mudarLinhas((atual) => atual.map((l) => (l.chave === chave ? { ...l, data } : l)))
    irPara(data)
  }

  /** Digitou (ou escolheu a data) numa linha vazia: ela vira uma linha de verdade. */
  const criar = (mudanca: Partial<Linha>) => {
    const chave = proximaChave++
    mudarLinhas((atual) => [...atual, { chave, data: dataNova, descricao: '', valor: '', valorTotal: '', ...mudanca }])
    if (mudanca.data) irPara(mudanca.data)
  }

  const mudarMes = (passo: -1 | 1) =>
    setVisto(({ ano, mes }) => {
      const d = new Date(ano, mes + passo, 1)
      return { ano: d.getFullYear(), mes: d.getMonth() }
    })

  // Clicar num dia: escolhe a data e leva o cursor para a primeira linha vazia (o que digitar entra nesse dia)
  const clicarDia = (d: string) => {
    setSelecionado(d)
    window.setTimeout(() => document.getElementById('contas-nova-descricao')?.focus(), 0)
  }

  // Total: a soma da coluna "Valor total" do mês (os valores digitados)
  const totalMes =
    Math.round(doMes.reduce((soma, l) => soma + (moedaParaNumero(l.valorTotal) ?? 0), 0) * 100) / 100
  const vazias = Math.max(1, LINHAS_MINIMO - doMes.length)

  const textoSituacao = (s: Situacao) =>
    s === 'salvando' ? 'Salvando...' : s === 'pendente' ? 'Digitando...' : s === 'erro' ? 'Não foi possível salvar' : 'Salvo'

  return (
    <div className="pagina tema-financeiro">
      <FaixaPagina
        titulo="Contas pessoais e Calendário"
        subtitulo="Anote datas, contas e valores. Os dias anotados ficam marcados no calendário e aparecem na tela inicial."
        Ilustracao={IlustracaoCalendario}
        voltar={{ para: '/app', rotulo: 'Início' }}
      />

      {erroCarregar ? (
        <div className="pagina-corpo">
          <AvisoPagina aviso={{ tipo: 'erro', texto: erroCarregar }} />
        </div>
      ) : !linhas ? (
        <div className="pagina-corpo">
          <p className="erp-carregando">Carregando...</p>
        </div>
      ) : (
        <div className="contas">
          {/* ---------- Esquerda: calendário e tabela ---------- */}
          <div className="contas-esquerda">
            <Folhinha
              grande
              listarFeriados
              ano={visto.ano}
              mes={visto.mes}
              onMudarMes={mudarMes}
              selecionado={selecionado}
              legenda
              marcas={(d) =>
                [enviosPorDia.has(d) && 'verde', lembretesPorDia.has(d) && 'laranja', descricoes.has(d) && 'amarelo'].filter(
                  (m): m is Marca => !!m,
                )
              }
              rotuloDia={(d) =>
                [
                  enviosPorDia.has(d) && `Mensagem programada para ${enviosPorDia.get(d)!.join(', ')}`,
                  lembretesPorDia.has(d) && `Lembrete de cliente: ${lembretesPorDia.get(d)!.join('; ')}`,
                ]
                  .filter(Boolean)
                  .join(' · ') || null
              }
              legendaDia={(d) => descricoes.get(d)?.join(' · ')}
              onDia={clicarDia}
            />

            <section className="contas-tabela-area" aria-labelledby="contas-lembretes">
              <header className="contas-tabela-topo">
                <h2 id="contas-lembretes">Lembretes de {MESES[visto.mes]}</h2>
                <span className={`contas-situacao ${situacao}`} role="status">
                  {textoSituacao(situacao)}
                </span>
              </header>

              <div className="contas-tabela-rolagem">
                <table className="contas-tabela">
                  <thead>
                    <tr>
                      <th scope="col" className="col-data">Datas</th>
                      <th scope="col">Descrição</th>
                      <th scope="col" className="col-valor">Valor</th>
                      <th scope="col" className="col-valor">Valor total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {doMes.map((l) => (
                      <tr key={l.chave} className={l.data === selecionado ? 'do-dia' : undefined}>
                        <td className="col-data">
                          {/* Clicar abre o seletor; o dia escolhido fica marcado no calendário */}
                          <input
                            type="date"
                            value={l.data}
                            aria-label="Data"
                            onClick={abrirSeletor}
                            onChange={(e) => mudarData(l.chave, e.target.value)}
                          />
                        </td>
                        <td>
                          <input
                            value={l.descricao}
                            maxLength={200}
                            aria-label="Descrição"
                            onChange={(e) => mudarCampo(l.chave, 'descricao', e.target.value)}
                          />
                        </td>
                        <td className="col-valor">
                          <input
                            value={l.valor}
                            inputMode="numeric"
                            placeholder="R$ 0,00"
                            aria-label="Valor"
                            onChange={(e) => mudarCampo(l.chave, 'valor', mascaraMoeda(e.target.value))}
                          />
                        </td>
                        <td className="col-valor">
                          <input
                            value={l.valorTotal}
                            inputMode="numeric"
                            placeholder="R$ 0,00"
                            aria-label="Valor total"
                            onChange={(e) => mudarCampo(l.chave, 'valorTotal', mascaraMoeda(e.target.value))}
                          />
                        </td>
                      </tr>
                    ))}
                    {/* Linhas vazias, prontas para digitar: a primeira recebe o cursor ao clicar num dia */}
                    {Array.from({ length: vazias }, (_, i) => (
                      <tr key={`vazia-${i}`} className="vazia">
                        <td className="col-data">
                          <input
                            type="date"
                            value=""
                            aria-label="Escolher a data de uma linha nova"
                            title={i === 0 ? `Sem escolher, a linha fica no dia ${dataBr(dataNova)}` : undefined}
                            onClick={abrirSeletor}
                            onChange={(e) => {
                              if (!e.target.value) return
                              criar({ data: e.target.value })
                              focarDepois('descricao')
                            }}
                          />
                        </td>
                        <td>
                          <input
                            id={i === 0 ? 'contas-nova-descricao' : undefined}
                            value=""
                            aria-label={i === 0 ? `Nova descrição para ${dataBr(dataNova)}` : 'Nova descrição'}
                            onChange={(e) => {
                              criar({ descricao: e.target.value })
                              focarDepois('descricao')
                            }}
                          />
                        </td>
                        <td className="col-valor">
                          <input
                            value=""
                            inputMode="numeric"
                            aria-label="Novo valor"
                            onChange={(e) => {
                              criar({ valor: mascaraMoeda(e.target.value) })
                              focarDepois('valor')
                            }}
                          />
                        </td>
                        <td className="col-valor">
                          <input
                            value=""
                            inputMode="numeric"
                            aria-label="Novo valor total"
                            onChange={(e) => {
                              criar({ valorTotal: mascaraMoeda(e.target.value) })
                              focarDepois('valorTotal')
                            }}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colSpan={2} />
                      <th scope="row" className="col-valor">
                        Total
                      </th>
                      <td className="col-valor contas-total">{formatarMoeda(totalMes)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </section>
          </div>

          {/* ---------- Direita: calculadora e rascunho ---------- */}
          <div className="contas-direita">
            <Calculadora />

            <section className="contas-rascunho" aria-labelledby="contas-rascunho-titulo">
              <header className="contas-tabela-topo">
                <h2 id="contas-rascunho-titulo">Rascunho</h2>
                <span className={`contas-situacao ${situacaoRascunho}`} role="status">
                  {textoSituacao(situacaoRascunho)}
                </span>
              </header>
              <textarea
                value={rascunho}
                maxLength={5000}
                aria-label="Rascunho"
                placeholder="Anotações livres..."
                onChange={(e) => {
                  mexeu.current.rascunho = true
                  setRascunho(e.target.value)
                }}
              />
            </section>
          </div>
        </div>
      )}
    </div>
  )
}

/** Depois que a linha vazia vira linha de verdade, o cursor vai para o mesmo campo (agora na linha nova). */
function focarDepois(campo: Campo) {
  window.setTimeout(() => {
    const linhas = document.querySelectorAll<HTMLTableRowElement>('.contas-tabela tbody tr:not(.vazia)')
    const ultima = linhas[linhas.length - 1]
    const indice = { descricao: 1, valor: 2, valorTotal: 3 }[campo]
    const alvo = ultima?.querySelectorAll<HTMLInputElement>('input')[indice]
    if (!alvo) return
    alvo.focus()
    const fim = alvo.value.length
    alvo.setSelectionRange?.(fim, fim)
  }, 0)
}
