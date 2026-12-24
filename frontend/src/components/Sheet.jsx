import { hhmm, longDate } from '../today/dates'
import LineFace from './LineFace'
import '../styles/sheet.css'

/** Nome, título e CRO, como saem nos documentos do paciente. */
const identity = (who) => [who.full_name, who.professional_title, who.license_number].filter(Boolean)

/**
 * Alto de um documento do paciente: a profissional que assina, quando ele saiu, de quem é e o rosto com os pontos.
 * face: { points, title }; sem ele o texto ocupa a largura toda.
 */
export function SheetHead({ professional, issued, title: Title = 'h1', name, face, children }) {
  return (
    <header className={`sheet-head ${face ? 'with-face' : ''}`.trim()}>
      <div className="sheet-by">
        <p>{identity(professional).map((text, i) => (i ? <span key={text}>{text}</span> : <strong key={text}>{text}</strong>))}</p>
        {issued && (
          <p className="muted">
            Emitido em {longDate(issued)}, às {hhmm(issued)}
          </p>
        )}
      </div>
      <div className="sheet-who">
        <Title className="sheet-name">{name}</Title>
        {children}
      </div>
      {face && <LineFace className="sheet-face" points={face.points} title={face.title} />}
    </header>
  )
}

/** Fim do documento: a linha para assinar, com o que identifica a profissional. */
export function SheetSign({ professional, patient, children }) {
  return (
    <footer className="sheet-sign">
      {children}
      <div className="sheet-lines">
        {patient && (
          <p>
            <strong>{patient}</strong>
            <span>Paciente</span>
          </p>
        )}
        <p>
          {identity(professional).map((text, i) => (i ? <span key={text}>{text}</span> : <strong key={text}>{text}</strong>))}
        </p>
      </div>
    </footer>
  )
}
