// Depoimentos da página pública.
// EXAMPLES existe só para desenhar a seção: textos e pessoas fictícios, que a versão compilada não inclui.
// Para publicar, ponha em REAL as frases de quem usa, com autorização por escrito. Enquanto REAL estiver vazia, a seção
// não aparece em produção.
const REAL = []

const EXAMPLES = import.meta.env.DEV
  ? [
      {
        quote: 'Eu abria três aplicativos e um caderno para fechar um atendimento. Hoje marco o rosto e o resto da ficha já está encaminhado.',
        name: 'Dra. Beatriz Camargo',
        place: 'Cirurgiã-dentista em Campinas',
        marks: [['testa', 'botox'], ['nasolabial', 'preenchimento']],
      },
      {
        quote: 'O que me ganhou foi ver a alergia antes de o paciente sentar na cadeira. Não preciso procurar.',
        name: 'Dr. Rafael Nogueira',
        place: 'Cirurgião-dentista em Recife',
        marks: [['mandibula', 'bioestimulador'], ['mento', 'preenchimento']],
      },
      {
        quote: 'Recolheram um lote e eu tinha a lista de quem recebeu na mesma hora.',
        name: 'Dra. Lívia Tavares',
        place: 'Cirurgiã-dentista em Curitiba',
        marks: [['periorbital', 'botox'], ['boca', 'skinbooster']],
      },
    ]
  : []

export const TESTIMONIALS = REAL.length ? REAL : EXAMPLES
export const ARE_EXAMPLES = !REAL.length
