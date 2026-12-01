# ViajAI — Gerador de Roteiros de Viagem com IA

Site que gera roteiros de viagem personalizados, dia a dia, usando a API da OpenAI. O usuário informa destino, cidade de origem, duração, número de pessoas, datas, interesses e orçamento (nível e, se quiser, um valor total em reais), e recebe um roteiro com atividades, refeições e dicas, que pode salvar, favoritar, compartilhar por link e exportar em PDF.

## Tecnologias

- **Front-end:** HTML5, CSS3 e JavaScript puro (sem frameworks)
- **IA:** OpenAI Chat Completions (`gpt-4o`, resposta em JSON; o modelo é trocado em `MODELO_OPENAI`, no topo de `js/criar.js`)
- **Lugares reais:** OpenStreetMap (Nominatim para achar a cidade e Overpass para listar os lugares), gratuito e sem chave
- **Fotos:** Wikidata e API pública da Wikipédia (a foto vem do lugar exato do OpenStreetMap; busca por texto só é aceita se o título do artigo bater com o nome do lugar)
- **Autenticação:** Firebase Authentication (email/senha e Google)
- **Banco de dados:** Firebase Firestore (roteiros compartilhados e perfis de usuário)
- **Armazenamento local:** `localStorage` (histórico e favoritos do usuário no navegador)
- **PDF:** [html2pdf.js](https://github.com/eKoopmans/html2pdf.js), carregado via CDN só quando o usuário exporta
 
## Como os dados são guardados

| Dado | Onde fica | Por quê |
|---|---|---|
| Conta do usuário | Firebase Authentication | Login seguro com email/senha e Google |
| Perfil | Firestore, coleção `users` | Dados extras do usuário |
| Roteiros criados e favoritos | `localStorage` do navegador | Acesso rápido, sem custo de banco |
| Roteiros compartilhados | Firestore, coleção `roteiros` | O link precisa abrir em qualquer dispositivo |
