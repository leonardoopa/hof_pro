import './faq.css'

const QUESTIONS = [
  ['Já posso usar?', 'Sim. O HOF PRO está em fase de testes, e o uso é grátis nesse período. Os preços desta página valem depois dela.'],
  ['É só para dentistas?', 'Por enquanto, sim. Ele foi feito para cirurgiões-dentistas com CRO que fazem harmonização facial.'],
  ['O sistema sugere dose ou conduta?', 'Não. Ele registra o que você decide e avisa o que falta ou pede atenção. A decisão clínica é sua.'],
  ['Funciona no celular?', 'Funciona no navegador do celular, do tablet e do computador, e dá para instalar na tela inicial. Precisa de internet.'],
  ['Ele manda mensagem para o paciente sozinho?', 'Não. O texto abre pronto no seu WhatsApp, e nada sai sem você tocar em enviar.'],
  ['Dá para conhecer sem cadastrar um paciente de verdade?', 'Dá. A conta nova oferece dados de demonstração, com pacientes fictícios.'],
]

export default function Faq() {
  return (
    <section className="lp-questions" id="duvidas" data-tone="page" aria-labelledby="duvidas-titulo">
      <div className="lp-wrap">
        <h2 id="duvidas-titulo">Antes de criar a conta</h2>
        <div>
          {QUESTIONS.map(([question, answer]) => (
            <details key={question}>
              <summary>{question}</summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  )
}
