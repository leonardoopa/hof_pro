# Origem: arquivos copiados do HOF PRO

- Repositório: HOF PRO (este repositório, `frontend/src/planning/`).
- Commit: `f621b45` (`f621b450ade0f9f6cab82b4969aedd222bfc5989`, "Merge pull request #34 from leonardoopa/staging").
- Copiados com `git show f621b45:<caminho>`, sem nenhuma alteração.
- Licença: código do próprio HOF PRO (mesmo autor deste repositório). O arquivo `canonical-face.json` contém só coordenadas de landmarks derivadas da malha canônica do MediaPipe (Apache-2.0, ver `../mediapipe/`).

| Arquivo aqui | Caminho no HOF PRO |
| --- | --- |
| `template.js` | `frontend/src/planning/template.js` |
| `regions.js` | `frontend/src/planning/regions.js` |
| `modelFace.js` | `frontend/src/planning/modelFace.js` |
| `canonical-face.json` | `frontend/src/planning/fixtures/canonical-face.json` |

Para atualizar, copie de novo do HOF PRO, troque o commit acima e rode `make catalog`.
Os arquivos `.js` são módulos ES (`import`/`export`); o Node 22 ou maior os carrega sem `package.json`.
