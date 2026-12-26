import './safety.css'

const FACTS = [
  ['Alerta sempre à vista', 'Alergia, gestação e anticoagulante aparecem em qualquer etapa da ficha, sem você procurar.'],
  ['Nada se apaga', 'Cada mudança na anamnese vira uma versão. Pagamento se estorna, paciente se arquiva.'],
  ['Antes e depois dentro da regra', 'A arte só é liberada com a autorização de imagem assinada, e sai com o seu nome e o seu CRO.'],
  ['Foto só com o seu acesso', 'Nenhuma foto tem endereço público. O alinhamento dos rostos roda no seu aparelho.'],
]

export default function Safety() {
  return (
    <section className="lp-protect" id="seguranca" data-tone="page" aria-labelledby="seguranca-titulo">
      <div className="lp-wrap">
        <h2 id="seguranca-titulo">O que protege você e o paciente.</h2>
        <dl>
          {FACTS.map(([term, text]) => (
            <div key={term}>
              <dt>{term}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}
