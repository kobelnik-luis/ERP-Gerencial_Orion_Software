import { useEffect, useState, type CSSProperties } from 'react'
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useSessaoExpirada } from '../../hooks/useSessaoExpirada'
import {
  expiracaoDoToken,
  fecharSistema,
  lerSessao,
  mensagemDe,
  podeFecharSistema,
  renovarSessao,
  sair,
  salvarSessao,
  sessaoAtual,
  type Sessao,
} from '../../services/api'
import type { ContextoErp } from './contexto'
import { FAIXA_TOPO, LOGO_TOPO } from './logoLoja'
import { caminhoDo, podeAcessar, PREFERENCIAS } from './modulos'
import './erp.css'

/*
  Estrutura do ERP (depois do login):
  - header: links pequenos (Minha conta, Empresa, Equipe) em cima da logo do Órion, a logo comprida da loja ao lado
    e o botão Sair (no computador da loja, fecha o Órion inteiro; as mensagens programadas continuam saindo);
  - conteúdo: a tela inicial com os botões grandes ou a página do módulo aberto.
*/
export default function ErpLayout() {
  const navigate = useNavigate()
  const location = useLocation()
  const sessaoExpirada = useSessaoExpirada()
  const [sessao, setSessao] = useState(lerSessao)
  // "Sair" no computador da loja: fecha o Órion inteiro (sistema, WhatsApp e banco)
  const [podeFechar, setPodeFechar] = useState(false)
  const [fechando, setFechando] = useState(false)
  const [erroFechar, setErroFechar] = useState<string | null>(null)
  const [fechado, setFechado] = useState(false)

  const atualizarSessao = (nova: Sessao) => {
    salvarSessao(nova)
    setSessao(nova)
  }

  // Atualiza permissões e empresa com o servidor (o administrador pode ter mudado algo).
  useEffect(() => {
    if (!sessao) return
    let ativo = true
    sessaoAtual(sessao.token)
      .then((atual) => {
        if (!ativo) return
        salvarSessao(atual)
        setSessao(atual)
      })
      // Sem conexão: continua com os dados guardados; sessão vencida ou desativada: volta ao login.
      .catch((erro) => ativo && sessaoExpirada(erro))
    return () => {
      ativo = false
    }
    // Só ao abrir o ERP (e a cada novo login); sessaoExpirada muda a cada render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessao?.token])

  // Sessão renovada sozinha enquanto o sistema está aberto (o token vale 30 dias): com mais de 1 dia de uso, pede um
  // novo — confere a cada 15 minutos e ao voltar para a janela (ex.: depois do computador dormir ou ficar dias parado).
  // Assim o sistema nunca "vence" no meio do uso e o que se digita não se perde por login vencido.
  useEffect(() => {
    if (!sessao) return
    const token = sessao.token
    const renovarSePreciso = () => {
      const vence = expiracaoDoToken(token)
      if (vence && vence - Date.now() < 29 * 24 * 60 * 60 * 1000 && vence > Date.now())
        renovarSessao(token)
          .then((nova) => {
            salvarSessao(nova)
            setSessao(nova)
          })
          .catch(() => {}) // vencida ou sem conexão: a próxima chamada leva ao login
    }
    renovarSePreciso()
    const id = window.setInterval(renovarSePreciso, 15 * 60 * 1000)
    const aoAparecer = () => document.visibilityState === 'visible' && renovarSePreciso()
    window.addEventListener('focus', renovarSePreciso)
    document.addEventListener('visibilitychange', aoAparecer)
    return () => {
      window.clearInterval(id)
      window.removeEventListener('focus', renovarSePreciso)
      document.removeEventListener('visibilitychange', aoAparecer)
    }
  }, [sessao?.token]) // eslint-disable-line react-hooks/exhaustive-deps

  // Programa da loja aberto no próprio computador: o "Sair" oferece fechar tudo
  useEffect(() => {
    if (!sessao) return
    let ativo = true
    podeFecharSistema(sessao.token)
      .then((r) => ativo && setPodeFechar(r.podeFechar))
      .catch(() => {})
    return () => {
      ativo = false
    }
  }, [sessao?.token]) // eslint-disable-line react-hooks/exhaustive-deps

  if (fechado) {
    return (
      <div className="erp-fechado" role="status">
        <img src="/imgs/orion-logo.png" alt="Órion" />
        <h1>O Órion foi fechado</h1>
        <p>A cópia de segurança foi feita e tudo foi fechado. Seus dados estão salvos.</p>
        <p>
          As mensagens programadas do WhatsApp continuam saindo no horário marcado: o Órion liga sozinho, escondido, só
          para enviá-las (o computador precisa estar ligado).
        </p>
        <p>Já pode fechar esta janela. Para abrir de novo, use o atalho “Órion” da Área de Trabalho.</p>
      </div>
    )
  }

  if (!sessao) return <Navigate to="/login" replace />

  const contexto: ContextoErp = { sessao, atualizarSessao }

  const sairDaConta = () => {
    sair()
    navigate('/', { replace: true })
  }

  // "Sair" no computador da loja: fecha tudo (sistema, WhatsApp e banco) de uma vez. As mensagens programadas
  // continuam: o Órion deixa marcado no Windows o horário da próxima e liga sozinho, escondido, para enviá-la.
  const fecharTudo = async () => {
    setFechando(true)
    setErroFechar(null)
    try {
      await fecharSistema(sessao.token)
      sair()
      setFechado(true)
      window.close() // só funciona em janelas abertas pelo próprio Órion; senão fica a mensagem
    } catch (erro) {
      setErroFechar(`Não foi possível fechar: ${mensagemDe(erro)}. Use o "Parar Orion" da pasta do programa.`)
      setFechando(false)
    }
  }

  // Tela inicial: topo grande (logos maiores); nas outras páginas, o mesmo topo mais baixo
  const naInicial = location.pathname === '/app' || location.pathname === '/app/'

  return (
    <div className="erp">
      {/* Topo azul com ondas: Minha conta, Empresa e Equipe no canto de cima; à esquerda a logo do Órion e a logo do Órion; a logo da loja grande
          no meio; o SAIR (X vermelho num quadrado branco) sempre no canto direito. Nas outras páginas, o mesmo topo mais baixo. */}
      <header
        className={naInicial ? 'erp-header grande' : 'erp-header'}
        style={{ '--faixa-topo': `url(${FAIXA_TOPO})` } as CSSProperties}
      >
        <nav className="erp-header-botoes" aria-label="Preferências">
          {PREFERENCIAS.filter((m) => podeAcessar(sessao.usuario, m)).map((m) => (
            <NavLink
              key={m.id}
              to={caminhoDo(m)}
              title={m.rotulo}
              className={({ isActive }) => (isActive ? 'erp-header-botao ativo' : 'erp-header-botao')}
            >
              <m.Icone tamanho={20} />
              {m.rotuloCurto ? (
                <>
                  <span className="erp-header-longo">{m.rotuloBotao ?? m.rotulo}</span>
                  <span className="erp-header-curto">{m.rotuloCurto}</span>
                </>
              ) : (
                <span>{m.rotuloBotao ?? m.rotulo}</span>
              )}
            </NavLink>
          ))}
        </nav>

        {/* Canto esquerdo: a logo do Órion */}
        <div className="erp-header-esquerda">
          <Link to="/app" className="erp-logo-link" aria-label="Órion — início">
            <img src="/imgs/orion-logo.png" alt="Órion" className="erp-logo" />
          </Link>
        </div>

        {/* Logo da loja (fundo transparente, sobre a faixa azul) */}
        <Link to="/app" className="erp-loja" aria-label={`${sessao.empresa.nome} — início`}>
          <img src={LOGO_TOPO} alt={sessao.empresa.nome} />
        </Link>

        {/* Sair (sempre no canto direito, em todas as páginas): no computador da loja fecha o Órion inteiro; nos outros aparelhos, só sai da conta */}
        <button
          type="button"
          className="erp-sair"
          onClick={() => (podeFechar ? void fecharTudo() : sairDaConta())}
          disabled={fechando}
          title={podeFechar ? 'Sair e fechar o Órion (as mensagens programadas continuam saindo)' : 'Sair da conta'}
        >
          <span className="erp-sair-icone" aria-hidden="true">
            <IconeSair />
          </span>
          <span className="erp-sair-texto">{fechando ? 'Fechando...' : 'Sair'}</span>
        </button>

      </header>

      {erroFechar && (
        <p className="erp-sair-erro" role="alert">
          {erroFechar}
        </p>
      )}

      <main className="erp-conteudo">
        <Outlet context={contexto} />
      </main>
    </div>
  )
}

/**
 * Símbolo de ligar/desligar vermelho, em 3D (como o da referência): o anel e a barra com brilho em cima e uma
 * "espessura" mais escura embaixo, dando volume.
 */
function IconeSair() {
  // Anel aberto em cima (de 40° a 320°, contando a partir do topo), centro (32, 34), raio 20
  const anel = 'M19.1 18.7 A20 20 0 1 0 44.9 18.7'
  return (
    <svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true">
      <defs>
        {/* Degradês pelo desenho inteiro (userSpaceOnUse): uma linha reta em pé não tem largura e,
            com o degradê pelo tamanho dela, o navegador nem desenharia a barra do meio */}
        <linearGradient id="sair-frente" gradientUnits="userSpaceOnUse" x1="0" y1="6" x2="0" y2="58">
          <stop offset="0%" stopColor="#ff6b5e" />
          <stop offset="45%" stopColor="#e3201b" />
          <stop offset="100%" stopColor="#b5110d" />
        </linearGradient>
        <linearGradient id="sair-lado" gradientUnits="userSpaceOnUse" x1="0" y1="6" x2="0" y2="60">
          <stop offset="0%" stopColor="#9c0d0a" />
          <stop offset="100%" stopColor="#6e0705" />
        </linearGradient>
      </defs>
      {/* Espessura (sombra 3D), um pouco abaixo e à direita */}
      <g transform="translate(1.6 3)" fill="none" stroke="url(#sair-lado)" strokeLinecap="round">
        <path d={anel} strokeWidth="9" />
        <path d="M32 9v22" strokeWidth="9" />
      </g>
      {/* Frente vermelha com brilho */}
      <g fill="none" stroke="url(#sair-frente)" strokeLinecap="round">
        <path d={anel} strokeWidth="9" />
        <path d="M32 9v22" strokeWidth="9" />
      </g>
      {/* Reflexo claro no alto do anel e da barra */}
      <g fill="none" stroke="#fff" strokeLinecap="round" opacity="0.45">
        <path d="M15.4 25.5 A18 18 0 0 1 18.6 21" strokeWidth="2.2" />
        <path d="M30.4 11v12" strokeWidth="2.2" />
      </g>
    </svg>
  )
}
