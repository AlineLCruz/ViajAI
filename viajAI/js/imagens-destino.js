// js/imagens-destino.js
// Imagens dos lugares (atividades, destinos e cards do painel).
//
// Como funciona:
// 1. Cada imagem nasce com um "placeholder" local (um SVG com degradê e emoji),
//    gerado no próprio navegador — por isso nunca aparece imagem quebrada.
// 2. Em seguida procuramos uma foto real, SEMPRE do jeito mais confiável primeiro:
//    a) Wikidata do lugar (vem do OpenStreetMap): é a foto oficial daquele lugar exato;
//    b) artigo da Wikipédia ligado ao lugar no OpenStreetMap (título exato, não busca);
//    c) artigos da Wikipédia a até 300 m das coordenadas do lugar, com nome parecido;
//    d) busca por texto, mas só aceita o artigo se o TÍTULO bater com o nome do lugar.
//    Se nada disso der certo, mantém o placeholder com emoji. Para uma atividade
//    específica, é melhor não mostrar uma foto genérica da cidade como se fosse o lugar.
// 3. Só aceitamos fotos de verdade: mapas, bandeiras, brasões e logos são descartados.
// 4. Quando a foto carrega, ela substitui o placeholder. Se não achar ou der
//    erro, o placeholder continua.
// 16. As buscas ficam em cache no localStorage para não repetir requisições.
//
// Versão anterior: pegava a primeira página de uma busca de texto livre que
// tivesse qualquer imagem, por isso vinham fotos "nada a ver" (pessoas, times,
// mapas). O cache antigo (v1) é apagado para essas fotos erradas sumirem.

const CACHE_IMAGENS_CHAVE = 'viajai_imagens_v4';
const CACHE_IMAGENS_MAX = 400;
const BUSCAS_SIMULTANEAS = 4;
const TEMPO_LIMITE_MS = 8000;
const RAIO_PROXIMIDADE_M = 300;

try { ['viajai_imagens_v1', 'viajai_imagens_v2', 'viajai_imagens_v3'].forEach(c => localStorage.removeItem(c)); } catch (e) { /* sem localStorage */ }

// ---------- Placeholder local ----------

const EMOJIS_POR_PALAVRA = [
    // Comida primeiro: "almoço no Time Out Market" deve virar 🍽️, não outra coisa
    [/almoco|jantar|restaurante|bistro|mercado|market|feira|gastronom|comida/, '🍽️'],
    [/museu|museum|galeria|arte/, '🏛️'],
    [/castelo|castle|fortaleza|forte|palacio|palace/, '🏰'],
    [/igreja|catedral|basilica|mosteiro|templo|church|cathedral|monastery|temple/, '⛪'],
    [/montanha|trilha|serra|mountain|trail|mirante|miradouro/, '⛰️'],
    [/parque|jardim|bosque|floresta|park|garden/, '🌳'],
    [/cafe|cafeteria|padaria|confeitaria|coffee/, '☕'],
    [/praia|beach|\bmar\b|ilha|island/, '🏖️'],
    [/\bbar\b|pub|noite|balada|show|musica/, '🎶'],
    [/compras|shopping|loja|rua|avenida/, '🛍️'],
    [/cachoeira|lago|rio|waterfall|lake|river/, '💧'],
    [/torre|tower|ponte|bridge|monumento/, '🗼'],
    [/hotel|hospedagem|pousada/, '🏨']
];

const PALETAS = [
    ['#2D8659', '#7FC8A0'],
    ['#B85C1F', '#F2B279'],
    ['#1F6F8B', '#8FD3E8'],
    ['#6B4FA0', '#C3B1E8'],
    ['#8A6D1F', '#E8D48F'],
    ['#A03A5A', '#F0A6BD']
];

function removerAcentos(texto) {
    return String(texto || '')
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .trim();
}

function hashTexto(texto) {
    let hash = 0;
    for (let i = 0; i < texto.length; i++) {
        hash = ((hash << 5) - hash + texto.charCodeAt(i)) | 0;
    }
    return Math.abs(hash);
}

function imagemPlaceholder(texto, largura = 400, altura = 300) {
    const normalizado = removerAcentos(texto);
    const emoji = (EMOJIS_POR_PALAVRA.find(([regex]) => regex.test(normalizado)) || [null, '📍'])[1];
    const [cor1, cor2] = PALETAS[hashTexto(normalizado || 'viajai') % PALETAS.length];
    const tamanhoEmoji = Math.round(Math.min(largura, altura) * 0.32);

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${largura}" height="${altura}" viewBox="0 0 ${largura} ${altura}">
        <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="${cor1}"/><stop offset="1" stop-color="${cor2}"/>
        </linearGradient></defs>
        <rect width="100%" height="100%" fill="url(#g)"/>
        <text x="50%" y="50%" text-anchor="middle" dominant-baseline="central" font-size="${tamanhoEmoji}">${emoji}</text>
    </svg>`;

    return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg);
}

// ---------- Cache ----------

let cacheImagens = null;

function lerCacheImagens() {
    if (cacheImagens) return cacheImagens;
    try {
        cacheImagens = JSON.parse(localStorage.getItem(CACHE_IMAGENS_CHAVE) || '{}');
    } catch (e) {
        cacheImagens = {};
    }
    return cacheImagens;
}

function salvarCacheImagens() {
    try {
        const chaves = Object.keys(cacheImagens);
        if (chaves.length > CACHE_IMAGENS_MAX) {
            chaves.slice(0, chaves.length - CACHE_IMAGENS_MAX).forEach(chave => delete cacheImagens[chave]);
        }
        localStorage.setItem(CACHE_IMAGENS_CHAVE, JSON.stringify(cacheImagens));
    } catch (e) {
        // localStorage cheio ou bloqueado: segue sem cache
    }
}

// ---------- Comparação de nomes ----------

// Palavras que não ajudam a identificar um lugar
const PALAVRAS_VAZIAS = new Set([
    'a', 'o', 'as', 'os', 'e', 'de', 'da', 'do', 'das', 'dos', 'em', 'no', 'na', 'nos', 'nas',
    'ao', 'aos', 'um', 'uma', 'para', 'pelo', 'pela', 'por', 'com', 'sao', 'santa', 'santo',
    'the', 'of', 'and', 'at', 'in', 'on', 'to', 'st', 'saint',
    'la', 'le', 'les', 'el', 'los', 'las', 'del', 'des', 'du', 'di', 'della', 'y', 'et', 'il'
]);

// Palavras que sozinhas não dizem QUAL lugar é ("Praia", "Museu", "Centro histórico")
const PALAVRAS_GENERICAS = new Set([
    'museu', 'museum', 'igreja', 'church', 'catedral', 'cathedral', 'praia', 'beach', 'parque', 'park',
    'jardim', 'garden', 'mercado', 'market', 'centro', 'historico', 'historic', 'cidade', 'city', 'old',
    'town', 'bairro', 'rua', 'street', 'praca', 'square', 'castelo', 'castle', 'torre', 'tower',
    'ponte', 'bridge', 'mirante', 'miradouro', 'viewpoint', 'restaurante', 'restaurant', 'cafe',
    'bar', 'feira', 'shopping', 'loja', 'local', 'tipico', 'tipica', 'tradicional', 'regional',
    'orla', 'porto', 'cais', 'lago', 'rio', 'trilha', 'cachoeira', 'zona', 'area', 'regiao',
    'palacio', 'palace', 'nacional', 'national', 'municipal', 'real', 'royal', 'grande', 'velho', 'velha',
    'novo', 'nova', 'antigo', 'antiga', 'central', 'principal', 'basilica', 'mosteiro', 'convento',
    'capela', 'templo', 'forte', 'fortaleza', 'teatro', 'galeria', 'monumento', 'estatua', 'avenida',
    'largo', 'mercado', 'jardins', 'parque', 'praias', 'museus', 'arte', 'historia', 'gallery'
]);

// Palavras de "ação" do nome da atividade, que não dizem qual é o lugar
const PALAVRAS_DE_ACAO = new Set([
    'visita', 'visitas', 'guiada', 'passeio', 'passeios', 'tour', 'caminhada', 'explorar', 'exploracao',
    'conhecer', 'descobrir', 'subida', 'ida', 'tarde', 'manha', 'noite', 'por', 'sol', 'almoco', 'jantar',
    'cafe', 'lanche', 'degustacao', 'compras', 'relaxar', 'parada', 'livre', 'chegada', 'dia', 'pelo',
    'pela', 'barco', 'pe', 'bicicleta', 'experiencia', 'aula', 'show', 'apresentacao', 'roteiro'
]);

// Artigos com estes termos entre parênteses não são o lugar: "Alfama (álbum)", "Pena (filme)"
const TITULO_NAO_E_LUGAR = /\((?:[^)]*\b)?(filme|album|banda|cancao|musica|livro|romance|novela|serie|jogo|clube|futebol|personagem|desambiguacao|film|song|band|novel|tv|game|club|surname|apelido|sobrenome|nome)\b[^)]*\)/;

function palavras(texto) {
    return removerAcentos(texto)
        .replace(/\([^)]*\)/g, ' ')
        .replace(/[^a-z0-9]+/g, ' ')
        .split(' ')
        .filter(p => p.length > 1 && !PALAVRAS_VAZIAS.has(p));
}

// Tira o "verbo" do nome da atividade: "Visita ao Museu do Prado" -> "Museu do Prado"
const PREFIXOS_ATIVIDADE = /^(visita(s)? (guiada )?(a|ao|a os|aos|à|às|as|o|os|pelo|pela)?|passeio(s)? (de barco )?(pelo|pela|pelos|pelas|por|no|na|ao|a|à|em)?|caminhada (pelo|pela|por|no|na|ao|até)?|tour (pelo|pela|por|no|na|ao|em)?|explor(ar|acao|ação) (o|a|os|as|do|da|pelo|pela)?|conhecer (o|a|os|as)?|descobrir (o|a|os|as)?|subida (ao|a|à|no)?|ida (ao|a|à)?|tarde (no|na|em|livre no|livre na)?|manha (no|na|em)?|manhã (no|na|em)?|noite (no|na|em)?|por do sol (no|na|em)?|pôr do sol (no|na|em)?|almo(c|ç)o (no|na|em)?|jantar (no|na|em)?|caf(e|é) da manh(a|ã) (no|na|em)?|lanche (no|na|em)?|degusta(c|ç)(a|ã)o (no|na|em)?|compras (no|na|em)?|relax(ar)? (no|na|em)?|parada (no|na|em)?)\s+/i;

function nucleoDoNome(nome) {
    let texto = String(nome || '').trim();
    // Às vezes a IA escreve "Museu X - Lisboa" ou "Museu X: arte moderna"
    texto = texto.split(/\s[-–—:|]\s|:\s/)[0];
    for (let i = 0; i < 2; i++) texto = texto.replace(PREFIXOS_ATIVIDADE, '');
    return texto.trim();
}

// Atividades que não são um lugar: usar a foto da cidade
const ATIVIDADE_GENERICA = /chegada|check.?in|check.?out|aeroporto|transfer|traslado|descanso|tempo livre|livre para|volta para|retorno|partida|embarque|despedida|hotel|hospedagem|acomoda/;
const ATIVIDADE_COMIDA = /almoco|jantar|cafe da manha|lanche|restaurante|degusta|gastronom|comida/;

// Quanto do nome procurado aparece no título do artigo (0 a 1)
function semelhanca(titulo, alvo, palavrasCidade = []) {
    const ignorar = new Set(palavrasCidade);
    const palavrasAlvo = [...new Set(palavras(alvo))].filter(p => !ignorar.has(p));
    if (!palavrasAlvo.length) return 0;

    const palavrasTitulo = new Set(palavras(titulo));
    const iguais = palavrasAlvo.filter(p => palavrasTitulo.has(p)).length;
    return iguais / palavrasAlvo.length;
}

// Raiz da palavra, para "jeronimos" casar com "jeronimo" e "jardins" com "jardim"
function raiz(palavra) {
    return palavra.length > 5 ? palavra.slice(0, 5) : palavra;
}

// O título do artigo é MESMO o lugar procurado?
// - todas as palavras "próprias" do nome (as que não são genéricas) têm que estar no título;
// - se o nome só tem palavras genéricas ("Palácio Nacional", "Catedral"), o título precisa
//   ter todas elas E citar a cidade (ex.: "Palácio Nacional de Sintra");
// - títulos de filme, banda, livro etc. são recusados.
function tituloCombina(titulo, alvo, palavrasCidade = []) {
    if (TITULO_NAO_E_LUGAR.test(removerAcentos(titulo))) return false;

    const cidade = new Set(palavrasCidade);
    const doTitulo = palavras(titulo);
    const raizesTitulo = new Set(doTitulo.map(raiz));
    const palavrasAlvo = [...new Set(palavras(alvo))].filter(p => !cidade.has(p) && !PALAVRAS_DE_ACAO.has(p));
    if (!palavrasAlvo.length) return false;

    const proprias = palavrasAlvo.filter(p => !PALAVRAS_GENERICAS.has(p));
    const genericas = palavrasAlvo.filter(p => PALAVRAS_GENERICAS.has(p));
    const temNoTitulo = p => raizesTitulo.has(raiz(p));

    if (proprias.length) {
        if (!proprias.every(temNoTitulo)) return false;
        // Metade das genéricas também (evita "Museu Picasso" -> "Pablo Picasso")
        return genericas.filter(temNoTitulo).length >= Math.ceil(genericas.length / 2);
    }

    const citaCidade = doTitulo.some(p => cidade.has(p));
    return citaCidade && genericas.every(temNoTitulo);
}

// O lugar do mapa ligado à atividade combina com o nome dela?
// A IA às vezes manda o código do lugar errado (ex.: "Passeio pela Alfama" ligado a uma
// igreja qualquer). Nesse caso não usamos a foto desse lugar.
function lugarCombinaComAtividade(lugar, busca, palavrasCidade = []) {
    if (!lugar || !lugar.nome) return false;
    const cidade = new Set(palavrasCidade);
    const textoAtividade = [busca.nome, busca.local].filter(Boolean).join(' ');
    const daAtividade = new Set(palavras(textoAtividade)
        .filter(p => !cidade.has(p) && !PALAVRAS_DE_ACAO.has(p))
        .map(raiz));
    if (!daAtividade.size) return true; // atividade sem nome útil: confia no mapa

    // Basta uma palavra em comum ("Torre" x "Torre de Belém"). Sem nenhuma
    // ("Passeio pela Alfama" x "Igreja de Santo Estêvão"), o lugar está errado.
    return palavras(lugar.nome).filter(p => !cidade.has(p)).some(p => daAtividade.has(raiz(p)));
}

function nomeMuitoGenerico(nome, palavrasCidade = []) {
    const ignorar = new Set(palavrasCidade);
    const lista = palavras(nome).filter(p => !ignorar.has(p));
    return lista.length === 0 || lista.every(p => PALAVRAS_GENERICAS.has(p));
}

// ---------- Filtro de "foto de verdade" ----------

const NAO_E_FOTO = /\b(map|mapa|locator|location|localizacao|localiza|flag|bandeira|coat|arms|brasao|bras|escudo|logo|logotipo|emblem|emblema|seal|selo|icon|icone|diagram|diagrama|signature|assinatura)\b/;

function ehFoto(url) {
    if (!url) return false;
    const arquivo = removerAcentos(decodeURIComponent(String(url).split('/').pop() || '').replace(/[_-]/g, ' '));
    if (!/\.(jpe?g|webp)(\?|$)/i.test(arquivo)) return false; // mapas/bandeiras quase sempre são .svg/.png
    return !NAO_E_FOTO.test(arquivo);
}

// ---------- Acesso às APIs (Wikipédia e Wikidata, sem chave) ----------

async function buscarJSON(url) {
    const controle = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controle ? setTimeout(() => controle.abort(), TEMPO_LIMITE_MS) : null;
    try {
        const resposta = await fetch(url, controle ? { signal: controle.signal } : undefined);
        if (!resposta.ok) throw new Error('HTTP ' + resposta.status);
        return await resposta.json();
    } finally {
        if (timer) clearTimeout(timer);
    }
}

function urlWikipedia(idioma, parametros) {
    return `https://${idioma}.wikipedia.org/w/api.php?` + new URLSearchParams({
        action: 'query',
        format: 'json',
        origin: '*',
        redirects: '1',
        prop: 'pageimages|pageprops',
        piprop: 'thumbnail',
        pithumbsize: '640',
        ppprop: 'disambiguation|wikibase_item',
        ...parametros
    });
}

function paginasDe(dados) {
    return Object.values((dados && dados.query && dados.query.pages) || {})
        .filter(p => !('missing' in p))
        .sort((a, b) => (a.index || 0) - (b.index || 0));
}

function fotoDaPagina(pagina) {
    if (!pagina || (pagina.pageprops && 'disambiguation' in pagina.pageprops)) return '';
    const url = pagina.thumbnail && pagina.thumbnail.source;
    return ehFoto(url) ? url : '';
}

// a) Foto oficial do item no Wikidata (propriedade P18 = "imagem")
async function fotoDoWikidata(qid) {
    if (!/^Q\d+$/i.test(String(qid || ''))) return '';
    const dados = await buscarJSON('https://www.wikidata.org/w/api.php?' + new URLSearchParams({
        action: 'wbgetentities',
        format: 'json',
        origin: '*',
        ids: qid.toUpperCase(),
        props: 'claims|sitelinks',
        sitefilter: 'ptwiki|enwiki'
    }));

    const entidade = dados && dados.entities && dados.entities[qid.toUpperCase()];
    if (!entidade) return '';

    const imagens = ((entidade.claims && entidade.claims.P18) || [])
        .map(c => c.mainsnak && c.mainsnak.datavalue && c.mainsnak.datavalue.value)
        .filter(Boolean);

    for (const arquivo of imagens) {
        const url = `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(arquivo)}?width=640`;
        if (ehFoto(arquivo)) return url;
    }

    // Sem P18: tenta a foto do artigo ligado a esse item
    const links = entidade.sitelinks || {};
    if (links.ptwiki) {
        const foto = await fotoDoArtigo('pt', links.ptwiki.title, false);
        if (foto) return foto;
    }
    if (links.enwiki) return fotoDoArtigo('en', links.enwiki.title, false);
    return '';
}

// b) Foto de um artigo pelo título EXATO (com redirecionamentos)
async function fotoDoArtigo(idioma, titulo, tentarWikidata = true) {
    if (!titulo) return '';
    const dados = await buscarJSON(urlWikipedia(idioma, { titles: titulo }));
    const pagina = paginasDe(dados)[0];
    if (!pagina || (pagina.pageprops && 'disambiguation' in pagina.pageprops)) return '';

    const foto = fotoDaPagina(pagina);
    if (foto) return foto;

    // A imagem principal do artigo era mapa/bandeira: tenta a foto do Wikidata
    const qid = pagina.pageprops && pagina.pageprops.wikibase_item;
    return tentarWikidata && qid ? fotoDoWikidata(qid) : '';
}

// Valor da tag "wikipedia" do OpenStreetMap: "pt:Torre de Belém" (ou só o título, nos roteiros antigos)
async function fotoDaTagWikipedia(valor, idiomaSalvo) {
    const texto = String(valor || '').trim();
    if (!texto) return '';
    const comIdioma = texto.match(/^([a-z]{2,3}(?:-[a-z]+)?):(.+)$/i);
    const idioma = (comIdioma ? comIdioma[1] : idiomaSalvo || '').toLowerCase();
    const titulo = comIdioma ? comIdioma[2] : texto;

    const idiomas = [...new Set([idioma, 'pt', 'en'].filter(Boolean))];
    for (const i of idiomas) {
        const foto = await fotoDoArtigo(i, titulo);
        if (foto) return foto;
    }
    return '';
}

// c) Artigos com coordenadas perto do lugar e com nome parecido
async function fotoPorProximidade(lat, lon, nome, palavrasCidade) {
    if (lat == null || lon == null || !nome) return '';
    for (const idioma of ['pt', 'en']) {
        const dados = await buscarJSON(urlWikipedia(idioma, {
            generator: 'geosearch',
            ggscoord: `${lat}|${lon}`,
            ggsradius: String(RAIO_PROXIMIDADE_M),
            ggslimit: '15'
        }));

        const candidata = paginasDe(dados)
            .filter(p => tituloCombina(p.title, nome, palavrasCidade) && fotoDaPagina(p))
            .map(p => ({ p, nota: semelhanca(p.title, nome, palavrasCidade) }))
            .sort((a, b) => b.nota - a.nota)[0];

        if (candidata) return fotoDaPagina(candidata.p);
    }
    return '';
}

// d) Busca por texto, aceitando só artigos cujo título bate com o nome
async function fotoPorTexto(nome, cidade, palavrasCidade) {
    // Nome só com palavras genéricas ("Palácio Nacional") ainda pode ser buscado:
    // tituloCombina exige que o título cite a cidade nesses casos.
    if (!nome || !palavras(nome).some(p => !palavrasCidade.includes(p) && !PALAVRAS_DE_ACAO.has(p))) return '';

    for (const idioma of ['pt', 'en']) {
        const dados = await buscarJSON(urlWikipedia(idioma, {
            generator: 'search',
            gsrsearch: cidade ? `${nome} ${cidade}` : nome,
            gsrnamespace: '0',
            gsrlimit: '8'
        }));

        const candidata = paginasDe(dados).find(p => tituloCombina(p.title, nome, palavrasCidade) && fotoDaPagina(p));

        if (candidata) return fotoDaPagina(candidata);
    }
    return '';
}

// Várias fotos escolhidas a dedo no Wikidata da cidade (para não repetir a mesma em todo card):
// P18 imagem, P8592 vista aérea, P3451 vista noturna, P4291 vista panorâmica, P5775 imagem do interior
const PROPRIEDADES_FOTOS_CIDADE = ['P18', 'P8592', 'P3451', 'P4291', 'P5775'];

async function itemWikidataDoArtigo(idioma, titulo) {
    const dados = await buscarJSON(urlWikipedia(idioma, { titles: titulo }));
    const pagina = paginasDe(dados)[0];
    if (!pagina || !pagina.pageprops || 'disambiguation' in pagina.pageprops) return '';
    return pagina.pageprops.wikibase_item || '';
}

// Lista de fotos da cidade (a principal primeiro, depois as do Wikidata)
async function fotosDaCidade(cidade, pais) {
    const fotos = [];
    const principal = await fotoDaCidade(cidade, pais);
    if (principal) fotos.push(principal);

    let qid = '';
    for (const idioma of ['pt', 'en']) {
        qid = await itemWikidataDoArtigo(idioma, cidade);
        if (qid) break;
    }
    if (!qid) return fotos;

    const dados = await buscarJSON('https://www.wikidata.org/w/api.php?' + new URLSearchParams({
        action: 'wbgetentities', format: 'json', origin: '*', ids: qid, props: 'claims'
    }));
    const claims = (dados && dados.entities && dados.entities[qid] && dados.entities[qid].claims) || {};

    PROPRIEDADES_FOTOS_CIDADE.forEach(prop => {
        (claims[prop] || []).forEach(c => {
            const arquivo = c.mainsnak && c.mainsnak.datavalue && c.mainsnak.datavalue.value;
            if (typeof arquivo === 'string' && ehFoto(arquivo)) {
                fotos.push(`https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(arquivo)}?width=640`);
            }
        });
    });

    // Remove repetidas (a principal costuma ser a mesma do P18)
    const nomeArquivo = url => removerAcentos(decodeURIComponent(url.split('/').pop().split('?')[0]).replace(/^\d+px-/, '').replace(/[_ ]/g, ''));
    const vistos = new Set();
    return fotos.filter(url => {
        const chave = nomeArquivo(url);
        if (vistos.has(chave)) return false;
        vistos.add(chave);
        return true;
    });
}

// Foto principal da cidade (cards do painel)
async function fotoDaCidade(cidade, pais) {
    if (!cidade) return '';
    const palavrasCidade = palavras(cidade);

    for (const idioma of ['pt', 'en']) {
        const exata = await fotoDoArtigo(idioma, cidade);
        if (exata) return exata;

        // Nome ambíguo ("Bonito"): procura "Bonito Brasil" e exige que o título comece pela cidade
        const dados = await buscarJSON(urlWikipedia(idioma, {
            generator: 'search',
            gsrsearch: [cidade, pais].filter(Boolean).join(' '),
            gsrnamespace: '0',
            gsrlimit: '6'
        }));
        const candidata = paginasDe(dados).find(p => {
            const titulo = palavras(p.title);
            return palavrasCidade.every((c, i) => titulo[i] === c) && fotoDaPagina(p);
        });
        if (candidata) return fotoDaPagina(candidata);
    }
    return '';
}

// ---------- Escolha da foto ----------

// Busca = { tipo: 'cidade' | 'lugar', nome, cidade, pais, lugar: { nome, wikidata, wikipedia, wikipediaIdioma, lat, lon } }
async function resolverImagem(busca) {
    const cidade = busca.cidade || '';
    const palavrasCidade = palavras(cidade);

    if (busca.tipo === 'cidade') return fotoDaCidade(cidade, busca.pais);

    const lugarDoMapa = busca.lugar || {};
    const nomeAtividade = removerAcentos(busca.nome);

    // Se o lugar ligado pela IA não tem nada a ver com o nome da atividade, ignora esse lugar
    const lugar = lugarCombinaComAtividade(lugarDoMapa, busca, palavrasCidade) ? lugarDoMapa : {};

    if (lugar.wikidata) {
        const foto = await fotoDoWikidata(lugar.wikidata);
        if (foto) return foto;
    }
    if (lugar.wikipedia) {
        const foto = await fotoDaTagWikipedia(lugar.wikipedia, lugar.wikipediaIdioma);
        if (foto) return foto;
    }
    if (lugar.nome && lugar.lat != null) {
        const foto = await fotoPorProximidade(lugar.lat, lugar.lon, lugar.nome, palavrasCidade);
        if (foto) return foto;
    }

    if (!ATIVIDADE_GENERICA.test(nomeAtividade)) {
        const nomes = [...new Set([lugar.nome, nucleoDoNome(busca.nome)].filter(Boolean))];
        for (const nome of nomes) {
            const foto = await fotoPorTexto(nome, cidade, palavrasCidade);
            if (foto) return foto;
        }
    }

    // Refeição sem foto do próprio restaurante: a ilustração 🍽️ combina mais que a foto da cidade
    if (ATIVIDADE_COMIDA.test(nomeAtividade) || /restaurante|cafe/.test(removerAcentos(lugarDoMapa.tipo))) return '';

    // Sem foto confiável do lugar: não usamos uma foto genérica da cidade.
    // O placeholder com emoji já foi renderizado e representa melhor a situação.
    return '';
}

const MARCA_FOTO_CIDADE = 'cidade:';
const fotosCidadeEmAndamento = {};   // cidade -> Promise<lista de fotos>
const fotosCidadeUsadas = {};        // cidade -> quantas já foram usadas nesta página

function proximaFotoDaCidade(cidade, pais) {
    const chave = removerAcentos(cidade);
    if (!chave) return Promise.resolve('');

    if (!fotosCidadeEmAndamento[chave]) {
        const cacheLista = lerCacheImagens()['lista:' + chave];
        fotosCidadeEmAndamento[chave] = cacheLista
            ? Promise.resolve(cacheLista)
            : fotosDaCidade(cidade, pais).then(lista => {
                lerCacheImagens()['lista:' + chave] = lista;
                salvarCacheImagens();
                return lista;
            }).catch(() => []);
    }

    // Reserva a vez agora (antes do await) para cada card pegar uma foto diferente
    const vez = fotosCidadeUsadas[chave] = (fotosCidadeUsadas[chave] || 0) + 1;
    return fotosCidadeEmAndamento[chave].then(lista => lista[vez - 1] || '');
}

// Aceita o formato antigo (lista de termos) usado em páginas já salvas
function normalizarBusca(dados) {
    if (Array.isArray(dados)) {
        const lista = dados.map(t => String(t || '').trim()).filter(Boolean);
        if (lista.length === 1) return { tipo: 'cidade', cidade: lista[0] };
        return { tipo: 'lugar', nome: lista[0], cidade: lista[lista.length - 1] };
    }
    return dados || {};
}

async function buscarImagem(dados) {
    const busca = normalizarBusca(dados);
    const cache = lerCacheImagens();
    const chave = removerAcentos(JSON.stringify(busca));

    if (!busca.nome && !busca.cidade && !busca.lugar) return '';

    let encontrada;
    if (chave in cache) {
        encontrada = cache[chave];
    } else {
        try {
            encontrada = await resolverImagem(busca);
        } catch (e) {
            // Sem internet ou API fora do ar: não guarda no cache, tenta de novo na próxima
            return '';
        }
        cache[chave] = encontrada;
        salvarCacheImagens();
    }

    return encontrada;
}

// ---------- Uso nas páginas ----------

function escaparAtributo(texto) {
    return String(texto ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

// Cidade sem o país: "Lisboa, Portugal" -> "Lisboa"
function cidadeDoDestino(destino) {
    return String(destino || '').split(',')[0].trim();
}

function paisDoDestino(destino) {
    const partes = String(destino || '').split(',').map(p => p.trim()).filter(Boolean);
    return partes.length > 1 ? partes[partes.length - 1] : '';
}

// Só o que importa do lugar real (não pesa no cache nem no link compartilhado)
function dadosDoLugar(lugar) {
    if (!lugar) return undefined;
    const { nome, wikidata, wikipedia, wikipediaIdioma, lat, lon, tipo } = lugar;
    return { nome, wikidata, wikipedia, wikipediaIdioma, lat, lon, tipo };
}

// Monta a tag <img> já com o placeholder e os dados para achar a foto real.
//   Atividade: htmlImagem({ nome: atividade.nome, lugar: atividade.lugarReal, destino, alt })
//   Cidade:    htmlImagem({ tipo: 'cidade', destino, alt })
//   (o formato antigo, termos: [...], ainda funciona)
function htmlImagem({ termos, tipo = 'lugar', nome = '', local = '', lugar = null, destino = '', alt = '', classe = '', largura = 400, altura = 300 }) {
    const busca = termos
        ? termos.filter(Boolean)
        : { tipo, nome, local, cidade: cidadeDoDestino(destino), pais: paisDoDestino(destino), lugar: dadosDoLugar(lugar) };
    const textoBase = termos ? termos.join(' ') : [nome, lugar && lugar.tipo, cidadeDoDestino(destino)].filter(Boolean).join(' ');

    return `<img src="${imagemPlaceholder(textoBase, largura, altura)}"
        data-busca="${escaparAtributo(JSON.stringify(busca))}"
        alt="${escaparAtributo(alt)}"
        ${classe ? `class="${escaparAtributo(classe)}"` : ''}
        loading="lazy">`;
}

// Procura todas as <img data-busca> dentro de "raiz" e troca pela foto real quando achar
function carregarImagensReais(raiz = document) {
    const imagens = Array.from(raiz.querySelectorAll('img[data-busca]:not([data-imagem-processada])'));
    let proxima = 0;
    // Cada carregamento representa uma tela/lista. Uma mesma foto não deve aparecer
    // em dois cards dessa lista; o segundo card permanece com o emoji contextual.
    const urlsUsadasNestaCarga = new Set();

    // Imagens escritas direto no HTML (sem src) recebem o placeholder na hora
    imagens.forEach(img => {
        const srcInicial = img.getAttribute('src');
        if (!srcInicial || srcInicial === window.location.href) {
            const rect = img.getBoundingClientRect();
            img.src = imagemPlaceholder(img.dataset.placeholder || img.alt, Math.round(rect.width) || 200, Math.round(rect.height) || 200);
        }
    });

    const processar = async () => {
        while (proxima < imagens.length) {
            const img = imagens[proxima++];
            img.setAttribute('data-imagem-processada', '1');

            let dados;
            try {
                dados = JSON.parse(img.getAttribute('data-busca') || '[]');
            } catch (e) {
                continue;
            }

            const url = await buscarImagem(dados);
            if (!url) continue;

            // Reserva a URL antes do teste assíncrono para evitar que dois workers
            // troquem cards diferentes pela mesma imagem ao mesmo tempo.
            if (urlsUsadasNestaCarga.has(url)) continue;
            urlsUsadasNestaCarga.add(url);

            // Só troca depois que a foto carregou de verdade (evita piscar ou quebrar)
            await new Promise(resolve => {
                const teste = new Image();
                teste.onload = () => { img.src = url; resolve(); };
                teste.onerror = () => { urlsUsadasNestaCarga.delete(url); resolve(); };
                teste.src = url;
            });
        }
    };

    for (let i = 0; i < BUSCAS_SIMULTANEAS; i++) processar();
}

// Qualquer imagem externa que quebrar (ex.: fotos de hotéis) vira placeholder
document.addEventListener('error', (evento) => {
    const img = evento.target;
    if (img instanceof HTMLImageElement) trocarPorPlaceholder(img);
}, true);

function trocarPorPlaceholder(img) {
    if (img.dataset.placeholderAplicado) return;
    img.dataset.placeholderAplicado = '1';
    img.src = imagemPlaceholder(img.alt || 'viagem', img.width || 400, img.height || 300);
}

document.addEventListener('DOMContentLoaded', () => {
    // Imagens que já quebraram antes deste script carregar
    document.querySelectorAll('img').forEach(img => {
        if (img.complete && img.naturalWidth === 0 && img.getAttribute('src') && !img.src.startsWith('data:')) {
            trocarPorPlaceholder(img);
        }
    });

    carregarImagensReais(document);
});
