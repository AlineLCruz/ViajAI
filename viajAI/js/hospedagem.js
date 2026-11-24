// js/hospedagem.js
// Seção "Onde ficar": três faixas de hospedagem (econômica, conforto e luxo)
// com o preço médio por noite NO DESTINO e o total da estadia.
//
// De onde vem o preço:
// 1. Roteiros novos: a IA estima o preço de mercado da cidade nas datas da
//    viagem (campo "hospedagem" do JSON, ver criar.js).
// 2. Roteiros antigos (sem esse campo) ou se a IA não mandar: tabela abaixo,
//    com o preço médio de um quarto duplo em hotel 3★–4★ por país/cidade.
// Antes eram três valores fixos (R$ 120 / 250 / 450) iguais para qualquer
// destino, por isso pareciam baratos demais.

// Quarto duplo, hotel 3★–4★ bem localizado, em R$ por noite (média de 2025/2026)
const PRECO_MEDIO_CIDADE = {
    'paris': 1150, 'londres': 1300, 'london': 1300, 'nova york': 1600, 'new york': 1600,
    'veneza': 1200, 'amsterda': 1150, 'amsterdam': 1150, 'zurique': 1500, 'genebra': 1500,
    'dubai': 950, 'tokyo': 850, 'toquio': 850, 'barcelona': 900, 'roma': 900, 'milao': 950,
    'florenca': 950, 'lisboa': 700, 'porto': 600, 'madri': 750, 'madrid': 750, 'berlim': 750,
    'miami': 1300, 'orlando': 850, 'las vegas': 850, 'los angeles': 1250, 'san francisco': 1300,
    'cancun': 1000, 'bariloche': 600, 'buenos aires': 450, 'santiago': 500, 'montevideu': 550,
    'rio de janeiro': 550, 'sao paulo': 450, 'gramado': 650, 'canela': 550, 'fernando de noronha': 1800,
    'florianopolis': 500, 'buzios': 700, 'armacao dos buzios': 700, 'paraty': 550, 'salvador': 400,
    'porto de galinhas': 650, 'jericoacoara': 650, 'bonito': 550, 'foz do iguacu': 400,
    'campos do jordao': 700, 'maceio': 450, 'natal': 400, 'recife': 400, 'fortaleza': 400
};

const PRECO_MEDIO_PAIS = {
    'brasil': 400, 'argentina': 420, 'chile': 480, 'uruguai': 550, 'peru': 380, 'colombia': 380,
    'mexico': 550, 'estados unidos': 1150, 'eua': 1150, 'usa': 1150, 'canada': 1000,
    'portugal': 650, 'espanha': 700, 'franca': 900, 'italia': 850, 'reino unido': 1050,
    'inglaterra': 1100, 'escocia': 950, 'irlanda': 1050, 'alemanha': 750, 'holanda': 1000,
    'paises baixos': 1000, 'belgica': 800, 'suica': 1450, 'austria': 800, 'grecia': 700,
    'croacia': 700, 'republica tcheca': 550, 'tchequia': 550, 'hungria': 500, 'polonia': 450,
    'turquia': 500, 'islandia': 1500, 'noruega': 1150, 'suecia': 950, 'dinamarca': 1150,
    'finlandia': 900, 'japao': 750, 'coreia do sul': 650, 'china': 500, 'tailandia': 330,
    'vietna': 280, 'indonesia': 380, 'india': 330, 'cingapura': 1150, 'emirados arabes unidos': 950,
    'egito': 380, 'marrocos': 420, 'africa do sul': 480, 'australia': 1000, 'nova zelandia': 950,
    'cuba': 450, 'republica dominicana': 650, 'costa rica': 600, 'panama': 550
};

const SIGLAS_ESTADOS_BR = /^(AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)$/i;

const FAIXAS_HOSPEDAGEM = [
    {
        chave: 'economico',
        titulo: 'Econômica',
        tipo: 'Pousadas e hostels (quarto privativo)',
        estrelas: 3,
        fator: 0.5,
        filtroBooking: 'class=2;class=3',
        imagem: 'https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?w=300&h=200&fit=crop'
    },
    {
        chave: 'moderado',
        titulo: 'Conforto',
        tipo: 'Hotéis 3★–4★ bem localizados',
        estrelas: 4,
        fator: 1,
        filtroBooking: 'class=3;class=4',
        imagem: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?w=300&h=200&fit=crop'
    },
    {
        chave: 'luxo',
        titulo: 'Luxo',
        tipo: 'Hotéis 5★',
        estrelas: 5,
        fator: 2.8,
        filtroBooking: 'class=5',
        imagem: 'https://images.unsplash.com/photo-1631049307264-da0ec9d70304?w=300&h=200&fit=crop'
    }
];

function normalizarLocal(texto) {
    return String(texto || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
        .toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
}

// Preço médio (faixa "conforto") pela tabela, a partir de "Cidade, País"
function precoMedioPelaTabela(destino) {
    const partes = String(destino || '').split(',').map(p => p.trim()).filter(Boolean);
    const cidade = normalizarLocal(partes[0]);
    const ultima = partes.length > 1 ? partes[partes.length - 1] : '';
    const pais = SIGLAS_ESTADOS_BR.test(ultima) ? 'brasil' : normalizarLocal(ultima);

    if (PRECO_MEDIO_CIDADE[cidade]) return PRECO_MEDIO_CIDADE[cidade];
    if (PRECO_MEDIO_PAIS[pais]) return PRECO_MEDIO_PAIS[pais];
    return 650; // destino desconhecido: média internacional
}

// Quantidade de noites: pelas datas, se houver; senão, dias - 1 (mínimo 1)
function noitesDaViagem(roteiro) {
    if (roteiro.dataInicio && roteiro.dataFim) {
        const inicio = new Date(roteiro.dataInicio + 'T12:00:00');
        const fim = new Date(roteiro.dataFim + 'T12:00:00');
        const noites = Math.round((fim - inicio) / 86400000);
        if (noites > 0) return noites;
    }
    return Math.max(1, (Number(roteiro.duracao) || 1) - 1);
}

// Preço por noite de cada faixa, JÁ considerando quantos quartos o grupo precisa
function precosHospedagem(roteiro) {
    const pessoas = Math.max(1, Number(roteiro.pessoas) || 2);
    const quartos = Math.ceil(pessoas / 2);
    const daIA = roteiro.hospedagem || {};
    const valido = v => Number.isFinite(Number(v)) && Number(v) >= 50;

    // A IA estima o valor do grupo (todos os quartos). Só usamos se as três faixas vieram coerentes.
    const usarIA = FAIXAS_HOSPEDAGEM.every(f => valido(daIA[f.chave]))
        && Number(daIA.economico) < Number(daIA.moderado)
        && Number(daIA.moderado) < Number(daIA.luxo);

    const base = precoMedioPelaTabela(roteiro.destino);
    const arredondar = v => Math.round(v / 10) * 10;

    const precos = {};
    FAIXAS_HOSPEDAGEM.forEach(f => {
        precos[f.chave] = usarIA ? arredondar(Number(daIA[f.chave])) : arredondar(base * f.fator * quartos);
    });

    return { precos, quartos, pessoas, noites: noitesDaViagem(roteiro), fonte: usarIA ? 'ia' : 'tabela' };
}

function linkBooking(roteiro, faixa, quartos) {
    const params = new URLSearchParams({ ss: roteiro.destino || '' });
    if (roteiro.dataInicio && roteiro.dataFim) {
        params.set('checkin', roteiro.dataInicio);
        params.set('checkout', roteiro.dataFim);
    }
    params.set('group_adults', String(Math.max(1, Number(roteiro.pessoas) || 2)));
    params.set('no_rooms', String(quartos));
    params.set('nflt', faixa.filtroBooking);
    return `https://www.booking.com/searchresults.html?${params.toString()}`;
}

// Monta a seção dentro de #hotelsGrid
function renderizarHospedagem(roteiro) {
    const grid = document.getElementById('hotelsGrid');
    if (!grid || !roteiro) return;

    const { precos, quartos, pessoas, noites, fonte } = precosHospedagem(roteiro);
    const reais = v => 'R$ ' + Number(v).toLocaleString('pt-BR');
    const textoQuartos = `${quartos} quarto${quartos > 1 ? 's' : ''} para ${pessoas} pessoa${pessoas > 1 ? 's' : ''}`;

    grid.innerHTML = FAIXAS_HOSPEDAGEM.map(faixa => {
        const ehDoOrcamento = (roteiro.orcamento || 'moderado') === faixa.chave;
        return `
            <div class="hotel-card${ehDoOrcamento ? ' hotel-card-destaque' : ''}">
                ${ehDoOrcamento ? '<span class="hotel-selo">Seu orçamento</span>' : ''}
                <img src="${faixa.imagem}" alt="Hospedagem ${faixa.titulo.toLowerCase()}" loading="lazy">
                <h3>${faixa.titulo}</h3>
                <p class="hotel-tipo">${faixa.tipo}</p>
                <p class="rating">${'⭐'.repeat(faixa.estrelas)}</p>
                <p class="price">~${reais(precos[faixa.chave])}/noite</p>
                <p class="hotel-total">≈ ${reais(precos[faixa.chave] * noites)} por ${noites} noite${noites > 1 ? 's' : ''} · ${textoQuartos}</p>
                <a class="btn-secondary hotel-botao" href="${linkBooking(roteiro, faixa, quartos)}" target="_blank" rel="noopener">Ver hotéis no Booking</a>
            </div>`;
    }).join('');

    const secao = grid.closest('.hotels-section');
    if (secao) {
        let aviso = secao.querySelector('.hotels-aviso');
        if (!aviso) {
            aviso = document.createElement('p');
            aviso.className = 'hotels-aviso';
            grid.insertAdjacentElement('afterend', aviso);
        }
        aviso.textContent = (fonte === 'ia'
            ? `Preços médios estimados pela IA para ${roteiro.destino || 'o destino'}`
            : `Preços médios de referência para ${roteiro.destino || 'o destino'}`)
            + (roteiro.dataInicio ? ' nas datas da viagem' : '')
            + '. Os valores reais variam com a época e a antecedência: confira no Booking.';
    }
}
