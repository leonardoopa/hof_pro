import Scene from './Scene'
import './term.css'

export default function Term({ journey }) {
  return (
    <Scene
      id="termo"
      className="lp-term"
      empty={!journey.length}
      title="Só aparece o termo que este plano pede."
      text="O paciente lê e assina na tela. Ficam registrados o texto assinado, a data, a hora e o IP."
    >
      <div className="lp-paper lp-sheet">
        <ul>
          {journey.map((j) => (
            <li key={j.key}>Termo de {j.term.toLowerCase()}</li>
          ))}
        </ul>
        <div className="lp-signature">
          <svg viewBox="0 0 420 110" role="img" aria-label="Assinatura de exemplo">
            <path pathLength="1" d="M22 74C40 20 66 8 62 40C58 72 34 92 40 74C48 50 82 48 88 62C92 74 74 82 78 68C82 54 100 54 104 64C108 74 116 72 122 56C126 46 132 50 130 62C128 74 140 74 148 58C154 48 162 52 158 64C156 74 168 72 176 60" />
            <path pathLength="1" d="M204 82C208 52 216 24 226 18C234 14 232 40 220 52C236 44 250 50 246 64C242 78 258 74 266 60C272 50 282 52 278 64C274 76 290 74 298 58C304 48 312 54 308 66C306 76 330 70 396 44" />
          </svg>
          <p>Clara Nunes (Demo)</p>
        </div>
      </div>
    </Scene>
  )
}
