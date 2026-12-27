import './faq.css'

const QUESTIONS = [
  ['Como eu assino?', 'Pelo WhatsApp. Escolha o plano mensal ou o anual, toque em assinar e combine o pagamento na conversa. Depois dele, você recebe um link para criar sua conta.'],
  ['É só para dentistas?', 'Por enquanto, sim. Ele foi feito para cirurgiões-dentistas com CRO que fazem harmonização facial.'],
  ['O sistema sugere dose ou conduta?', 'Não. Ele registra o que você decide e avisa o que falta ou pede atenção. A decisão clínica é sua.'],
  ['Funciona no celular?', 'Funciona no navegador do celular, do tablet e do computador, e dá para instalar na tela inicial. Precisa de internet.'],
  ['Ele manda mensagem para o paciente sozinho?', 'Não. O texto abre pronto no seu WhatsApp, e nada sai sem você tocar em enviar.'],
  ['Dá para conhecer sem cadastrar um paciente de verdade?', 'Dá. A conta nova oferece dados de demonstração, com pacientes fictícios.'],
]

export default function Faq() {
  return (
    <section className="lp-questions" id="duvidas" aria-labelledby="duvidas-titulo">
      <div className="lp-wrap">
        <h2 id="duvidas-titulo">Antes de assinar</h2>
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
