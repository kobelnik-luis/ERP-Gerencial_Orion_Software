import { useState, type KeyboardEvent } from 'react'
import './calculadora.css'

type Operador = '+' | '−' | '×' | '÷'

type Estado = {
  /** O que aparece no visor (com ponto decimal; vira vírgula só na tela). */
  visor: string
  acumulado: number | null
  operador: Operador | null
  /** O próximo número digitado começa um número novo (depois de um operador ou do "="). */
  novo: boolean
  erro: boolean
}

const INICIAL: Estado = { visor: '0', acumulado: null, operador: null, novo: true, erro: false }
const DIGITOS_MAXIMO = 12

/** Número para o visor: até 12 dígitos, sem zeros sobrando no fim. */
function paraVisor(n: number): string {
  if (!Number.isFinite(n)) return 'Erro'
  const inteiro = Math.abs(Math.trunc(n)).toString().length
  if (inteiro > DIGITOS_MAXIMO) return n.toExponential(5)
  return String(Number(n.toFixed(Math.max(0, DIGITOS_MAXIMO - inteiro))))
}

function calcular(a: number, b: number, op: Operador): number {
  switch (op) {
    case '+':
      return a + b
    case '−':
      return a - b
    case '×':
      return a * b
    case '÷':
      return b === 0 ? NaN : a / b
  }
}

/** Visor com vírgula decimal e pontos de milhar (como numa calculadora de mesa brasileira). */
function mostrar(visor: string): string {
  if (visor === 'Erro' || visor.includes('e')) return visor.replace('.', ',')
  const negativo = visor.startsWith('-')
  const [inteiro, decimal] = visor.replace('-', '').split('.')
  const comPontos = inteiro!.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return `${negativo ? '-' : ''}${comPontos}${decimal !== undefined ? `,${decimal}` : ''}`
}

/**
 * Calculadora de mesa, simples: as quatro contas, porcentagem, raiz, troca de sinal e o C (apaga tudo).
 * Funciona com o mouse e com o teclado (números, + − * /, Enter, vírgula, Backspace e Esc).
 */
export default function Calculadora() {
  const [e, setE] = useState<Estado>(INICIAL)
  const valor = () => Number(e.visor) || 0

  const atualizar = (mudanca: Partial<Estado>) => setE((atual) => ({ ...atual, ...mudanca }))
  const limpar = () => setE(INICIAL)

  const digito = (d: string) => {
    if (e.erro) return setE({ ...INICIAL, visor: d === '.' ? '0.' : d, novo: false })
    if (e.novo) return atualizar({ visor: d === '.' ? '0.' : d, novo: false })
    if (d === '.' && e.visor.includes('.')) return
    if (e.visor.replace(/[-.]/g, '').length >= DIGITOS_MAXIMO) return
    atualizar({ visor: e.visor === '0' && d !== '.' ? d : e.visor + d })
  }

  const operador = (op: Operador) => {
    if (e.erro) return
    if (e.operador && !e.novo && e.acumulado !== null) {
      const r = calcular(e.acumulado, valor(), e.operador)
      if (!Number.isFinite(r)) return atualizar({ visor: 'Erro', erro: true, acumulado: null, operador: null, novo: true })
      return atualizar({ visor: paraVisor(r), acumulado: r, operador: op, novo: true })
    }
    atualizar({ acumulado: valor(), operador: op, novo: true })
  }

  const igual = () => {
    if (e.erro || !e.operador || e.acumulado === null) return atualizar({ novo: true })
    const r = calcular(e.acumulado, valor(), e.operador)
    if (!Number.isFinite(r)) return atualizar({ visor: 'Erro', erro: true, acumulado: null, operador: null, novo: true })
    atualizar({ visor: paraVisor(r), acumulado: null, operador: null, novo: true })
  }

  // %: com + ou −, é a porcentagem do número anterior (100 + 10% = 110); com × ou ÷, vira x/100
  const porcento = () => {
    if (e.erro) return
    const x = valor()
    const r = e.operador && e.acumulado !== null && (e.operador === '+' || e.operador === '−') ? (e.acumulado * x) / 100 : x / 100
    atualizar({ visor: paraVisor(r), novo: false })
  }

  const raiz = () => {
    if (e.erro) return
    const x = valor()
    if (x < 0) return atualizar({ visor: 'Erro', erro: true, novo: true })
    atualizar({ visor: paraVisor(Math.sqrt(x)), novo: true })
  }

  const sinal = () => {
    if (e.erro || e.visor === '0') return
    atualizar({ visor: e.visor.startsWith('-') ? e.visor.slice(1) : `-${e.visor}` })
  }

  const apagarUltimo = () => {
    if (e.erro || e.novo) return
    const v = e.visor.slice(0, -1)
    atualizar({ visor: v === '' || v === '-' ? '0' : v })
  }

  const teclado = (ev: KeyboardEvent<HTMLDivElement>) => {
    const k = ev.key
    const acoes: Record<string, () => void> = {
      '+': () => operador('+'),
      '-': () => operador('−'),
      '*': () => operador('×'),
      x: () => operador('×'),
      '/': () => operador('÷'),
      Enter: igual,
      '=': igual,
      ',': () => digito('.'),
      '.': () => digito('.'),
      '%': porcento,
      Backspace: apagarUltimo,
      Escape: limpar,
      Delete: limpar,
    }
    if (/^\d$/.test(k)) digito(k)
    else if (acoes[k]) acoes[k]()
    else return
    ev.preventDefault()
  }

  const Botao = ({ rotulo, acao, classe, titulo }: { rotulo: string; acao: () => void; classe?: string; titulo?: string }) => (
    <button type="button" className={classe ? `calc-tecla ${classe}` : 'calc-tecla'} onClick={acao} title={titulo} aria-label={titulo ?? rotulo}>
      {rotulo}
    </button>
  )

  return (
    // Clicar na calculadora deixa ela pronta para o teclado
    <div className="calculadora" role="group" aria-label="Calculadora" tabIndex={0} onKeyDown={teclado}>
      <div className="calc-visor" aria-live="polite" aria-atomic="true">
        <span className="calc-indicadores" aria-hidden="true">
          {e.operador && <span>{e.operador}</span>}
        </span>
        <output className="calc-numero">{mostrar(e.visor)}</output>
      </div>

      <div className="calc-teclas">
        <Botao rotulo="C" acao={limpar} classe="limpar forte inteiro" titulo="Apaga tudo" />

        <Botao rotulo="7" acao={() => digito('7')} />
        <Botao rotulo="8" acao={() => digito('8')} />
        <Botao rotulo="9" acao={() => digito('9')} />
        <Botao rotulo="%" acao={porcento} classe="operacao" titulo="Porcentagem" />
        <Botao rotulo="√" acao={raiz} classe="operacao" titulo="Raiz quadrada" />

        <Botao rotulo="4" acao={() => digito('4')} />
        <Botao rotulo="5" acao={() => digito('5')} />
        <Botao rotulo="6" acao={() => digito('6')} />
        <Botao rotulo="×" acao={() => operador('×')} classe="operacao" titulo="Vezes" />
        <Botao rotulo="÷" acao={() => operador('÷')} classe="operacao" titulo="Dividido por" />

        <Botao rotulo="1" acao={() => digito('1')} />
        <Botao rotulo="2" acao={() => digito('2')} />
        <Botao rotulo="3" acao={() => digito('3')} />
        <Botao rotulo="+" acao={() => operador('+')} classe="operacao mais" titulo="Mais" />
        <Botao rotulo="−" acao={() => operador('−')} classe="operacao" titulo="Menos" />

        <Botao rotulo="0" acao={() => digito('0')} />
        <Botao rotulo="," acao={() => digito('.')} titulo="Vírgula" />
        <Botao rotulo="+/−" acao={sinal} titulo="Troca o sinal" />
        <Botao rotulo="=" acao={igual} classe="operacao igual" titulo="Igual" />
      </div>
    </div>
  )
}
