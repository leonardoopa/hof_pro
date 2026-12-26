import Scene from './Scene'

export default function Term({ journey }) {
  return (
    <Scene
      id="termo"
      empty={!journey.length}
      title="Só aparece o termo que este plano pede."
      text="O paciente lê e assina na tela. Ficam registrados o texto assinado, a data, a hora e o IP."
    >
      <ul className="lp-plain">
        {journey.map((j) => (
          <li key={j.key}>Termo de {j.term.toLowerCase()}</li>
        ))}
      </ul>
      <p className="lp-note">Clara Nunes (Demo)</p>
    </Scene>
  )
}
