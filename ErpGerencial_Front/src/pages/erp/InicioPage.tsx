import type { CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { IconeMais } from '../../components/icones/Icones'
import { useErp } from './contexto'
import AvisoBackup from './AvisoBackup'
import DatasLembretes from './DatasLembretes'
import MensagensHoje from './MensagensHoje'
import { caminhoDo, MODULOS, MODULOS_PRINCIPAIS, podeAcessar, tem } from './modulos'

const CLIENTES = MODULOS.find((m) => m.id === 'clientes')!

/*
  Tela inicial do ERP: um botão grande para cada módulo, com ilustração e nome, todos numa fileira só.
  Cada módulo tem a sua cor, e o botão pequeno dele fica logo acima, na mesma cor — fácil de associar,
  inclusive para quem tem dislexia. Embaixo: as mensagens automáticas de hoje e, ao lado, as datas e
  lembretes da página "Contas pessoais e Calendário". A loja e o Órion aparecem no topo (ErpLayout).
*/
export default function InicioPage() {
  const { sessao } = useErp()
  const { usuario } = sessao
  // Cada pessoa vê só os módulos liberados para ela.
  const modulos = MODULOS_PRINCIPAIS.filter((m) => podeAcessar(usuario, m)).map((m) => ({
    ...m,
    // O botão pequeno só aparece para quem tem a permissão dele (sem permissão: todos que veem o módulo).
    cadastro: m.cadastro && (!m.cadastro.permissao || tem(usuario, m.cadastro.permissao)) ? m.cadastro : undefined,
  }))
  const algumCadastro = modulos.some((m) => m.cadastro)
  const verMensagens = podeAcessar(usuario, CLIENTES)
  // Colunas da grade (blocos e linha de baixo usam a mesma, para ficarem alinhados); no mínimo 3
  const colunas = Math.max(3, modulos.length)

  return (
    <div className="pagina tema-produtos pagina-inicio">
      <div className="erp-inicio">
        {/* Só aparece se a última cópia de segurança tiver mais de 1 dia */}
        {usuario.administrador && <AvisoBackup />}
        {modulos.length === 0 && (
          <p className="erp-inicio-texto">Nenhum módulo liberado. Fale com o administrador.</p>
        )}

        <nav className="erp-blocos" aria-label="Módulos" style={{ '--colunas': colunas } as CSSProperties}>
          {modulos.map(({ Ilustracao, cadastro, ...m }) => (
            <div key={m.id} className={`erp-modulo tema-${m.id}`}>
              {cadastro ? (
                cadastro.externo ? (
                  <a href={cadastro.para} target="_blank" rel="noreferrer" className="erp-cadastro">
                    {cadastro.Icone ? <cadastro.Icone tamanho={20} /> : <IconeMais tamanho={20} />}
                    {cadastro.rotulo}
                  </a>
                ) : (
                  <Link to={cadastro.para} className="erp-cadastro">
                    {cadastro.Icone ? <cadastro.Icone tamanho={20} /> : <IconeMais tamanho={20} />}
                    {cadastro.rotulo}
                  </Link>
                )
              ) : (
                algumCadastro && <span className="erp-cadastro-vazio" aria-hidden="true" />
              )}

              <Link to={caminhoDo(m)} className="erp-bloco">
                <span className="erp-bloco-arte">
                  <span className="erp-bloco-imagem" aria-hidden="true">
                    {Ilustracao ? <Ilustracao tamanho={160} /> : <m.Icone tamanho={64} />}
                  </span>
                </span>
                <span className="erp-bloco-corpo">
                  {/* Onda que separa a ilustração (branca) do nome (azul), como no desenho */}
                  <svg className="erp-bloco-onda" viewBox="0 0 200 24" preserveAspectRatio="none" aria-hidden="true">
                    <path className="claro" d="M0 14 C 45 0, 95 26, 145 12 S 190 2, 200 8 L 200 24 L 0 24 Z" />
                    <path d="M0 18 C 45 4, 95 30, 145 16 S 190 6, 200 12 L 200 24 L 0 24 Z" />
                  </svg>
                  <span className="erp-bloco-titulo">{m.rotulo}</span>
                </span>
              </Link>
            </div>
          ))}
        </nav>

        {/* Linha de baixo, na mesma grade dos blocos: as mensagens de hoje e, ao lado, as datas e lembretes */}
        <div
          className={verMensagens ? 'erp-inicio-rodape' : 'erp-inicio-rodape sem-mensagens'}
          style={{ '--colunas': colunas } as CSSProperties}
        >
          {verMensagens && <MensagensHoje />}
          <DatasLembretes />
        </div>
      </div>
    </div>
  )
}
