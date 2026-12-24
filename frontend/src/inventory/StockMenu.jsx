import { useRef, useState } from 'react'
import ActionMenu from '../components/ActionMenu'

const ROOM = 240 // altura do menu mais a barra de baixo do celular

/** Menu de uma linha do estoque. Perto do pé da tela abre para cima; a ação escolhida devolve o foco ao botão, que é para
 *  onde a janela aberta por ela volta ao fechar. */
export default function StockMenu({ label, children }) {
  const button = useRef(null)
  const [up, setUp] = useState(false)
  return (
    <div
      className={`stock-menu ${up ? 'up' : ''}`.trim()}
      onClick={(e) => {
        if (!e.target.closest('.action-list')) setUp(window.innerHeight - button.current.getBoundingClientRect().bottom < ROOM)
        else if (e.target.closest('button')) button.current.focus()
      }}
    >
      <ActionMenu label={label} buttonRef={button}>
        {children}
      </ActionMenu>
    </div>
  )
}
