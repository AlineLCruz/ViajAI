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

## Estrutura do projeto

viajAI/
├── index.html              # Redireciona para indice.html
├── indice.html             # Página inicial
├── login.html              # Login
├── cadastro.html           # Cadastro
├── criar.html              # Formulário em etapas para gerar o roteiro
├── resultado.html          # Roteiro gerado (salvar, favoritar, compartilhar, PDF)
├── painel.html             # Painel do usuário (Explorar, Minhas Viagens, Favoritos)
├── compartilhado.html      # Visualização pública de um roteiro compartilhado
├── demonstracao.html       # Demonstração do produto
├── firestore.rules         # Regras de segurança do Firestore
├── CONFIGURAR-CHAVE-OPENAI.md # Passo a passo para configurar a chave da OpenAI
├── estilos/                # CSS de cada página + principal.css (global)
├── imagens/                # Logos
└── js/
    ├── config-firebase.js  # Inicializa Firebase (auth + db). 
    ├── config-openai.example.js # Modelo do arquivo da chave da OpenAI (vai para o GitHub)
    ├── config-openai.js    # Chave da OpenAI de verdade. SÓ no seu computador (está no .gitignore)
    ├── autenticacao.js     # Login/cadastro pelo modal e estado do usuário no cabeçalho
    ├── login.js            # Página de login
    ├── cadastro.js         # Página de cadastro
    ├── criar.js            # Formulário, validações, prompt e chamada à OpenAI
    ├── resultado.js        # Exibição do roteiro e ações (compartilhar, PDF, reservar...)
    ├── compartilhado.js    # Carrega o roteiro público do Firestore
    ├── painel.js           # Lista roteiros salvos e favoritos
    ├── exportar-pdf.js     # Geração do PDF (usado em resultado e compartilhado)
    ├── menu-mobile.js      # Botão "Menu" que abre a navegação no celular
    ├── hospedagem.js       # "Onde ficar": preço por noite de cada faixa 
    ├── imagens-destino.js  # Fotos dos lugares (Wikidata/Wikipédia, com checagem de nome) e ilustração reserva
    ├── lugares-reais.js    # Busca lugares reais no OpenStreetMap e confere as escolhas da IA
    ├── link-roteiro.js     # Compacta o roteiro dentro do link (plano B do compartilhamento)
    ├── principal.js        # Página inicial: leva o formulário e o botão final para criar.html
    └── demonstracao.js     # Scripts da página de demonstração
```

## Como os dados são guardados

| Dado | Onde fica | Por quê |
|---|---|---|
| Conta do usuário | Firebase Authentication | Login seguro com email/senha e Google |
| Perfil | Firestore, coleção `users` | Dados extras do usuário |
| Roteiros criados e favoritos | `localStorage` do navegador | Acesso rápido, sem custo de banco |
| Roteiros compartilhados | Firestore, coleção `roteiros` | O link precisa abrir em qualquer dispositivo |
