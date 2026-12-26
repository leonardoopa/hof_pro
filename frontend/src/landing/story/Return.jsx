import Scene from './Scene'

const longDate = (date) => date.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' })

export default function Return({ journey }) {
  return (
    <Scene
      id="retorno"
      empty={!journey.length}
      title="E o retorno já tem data."
      text="Você define o prazo de cada produto. Quando chega a hora, a mensagem abre pronta no seu WhatsApp, e quem envia é você."
    >
      <ul className="lp-plain">
        {[...journey]
          .sort((a, b) => a.back - b.back)
          .map((j) => (
            <li key={j.key}>
              <span>{j.label}</span>
              <b className="num">{longDate(j.back)}</b>
            </li>
          ))}
      </ul>
      <p className="lp-note">Olá, Clara! Tudo bem? Quando puder, podemos marcar uma avaliação de retorno. Me diga o melhor dia e horário para você.</p>
    </Scene>
  )
}
