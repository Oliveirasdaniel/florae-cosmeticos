/* ===========================================================
   Florae Cosméticos — interações
   =========================================================== */
(function () {
    'use strict';

    /* ---------- Utilidades ---------- */

    const $ = (sel, ctx = document) => ctx.querySelector(sel);
    const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));

    const moeda = new Intl.NumberFormat('pt-BR', {
        style: 'currency',
        currency: 'BRL'
    });

    const CHAVE_STORAGE = 'florae:carrinho';

    /** localStorage pode lançar (modo privado, cookies bloqueados). */
    const storage = {
        ler() {
            try {
                const bruto = localStorage.getItem(CHAVE_STORAGE);
                const dados = bruto ? JSON.parse(bruto) : [];
                return Array.isArray(dados) ? dados : [];
            } catch (e) {
                return [];
            }
        },
        gravar(dados) {
            try {
                localStorage.setItem(CHAVE_STORAGE, JSON.stringify(dados));
            } catch (e) {
                /* silencioso: o carrinho segue funcionando na sessão */
            }
        }
    };

    /* ---------- Toast ---------- */

    const elToast = $('#toast');
    let timerToast;

    function toast(mensagem) {
        if (!elToast) return;
        elToast.textContent = mensagem;
        elToast.classList.add('is-visivel');
        clearTimeout(timerToast);
        timerToast = setTimeout(() => elToast.classList.remove('is-visivel'), 2600);
    }

    /* ---------- Camadas sobrepostas (carrinho + modal) ---------- */

    const overlay = $('#overlay');
    const SELETOR_FOCAVEL =
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

    let camadaAberta = null;
    let ultimoFoco = null;

    function abrirCamada(elemento) {
        if (camadaAberta) fecharCamada();

        ultimoFoco = document.activeElement;
        camadaAberta = elemento;

        elemento.classList.add('is-aberto');
        elemento.setAttribute('aria-hidden', 'false');

        overlay.hidden = false;
        // força um reflow para que a transição de opacidade rode
        void overlay.offsetWidth;
        overlay.classList.add('is-aberto');

        document.body.style.overflow = 'hidden';

        const primeiro = $$(SELETOR_FOCAVEL, elemento)[0];
        if (primeiro) primeiro.focus();
    }

    function fecharCamada() {
        if (!camadaAberta) return;

        camadaAberta.classList.remove('is-aberto');
        camadaAberta.setAttribute('aria-hidden', 'true');
        camadaAberta = null;

        overlay.classList.remove('is-aberto');
        overlay.hidden = true;

        document.body.style.overflow = '';

        if (ultimoFoco && document.contains(ultimoFoco)) ultimoFoco.focus();
        ultimoFoco = null;
    }

    overlay.addEventListener('click', fecharCamada);

    // O modal de produto também fecha ao clicar no fundo escuro do próprio modal.
    const modalProduto = $('#modal-produto');
    modalProduto.addEventListener('click', (evento) => {
        if (evento.target === modalProduto) fecharCamada();
    });

    $$('[data-fechar]').forEach((btn) => btn.addEventListener('click', fecharCamada));

    document.addEventListener('keydown', (evento) => {
        if (!camadaAberta) return;

        if (evento.key === 'Escape') {
            fecharCamada();
            return;
        }

        // Mantém o foco preso dentro da camada aberta.
        if (evento.key === 'Tab') {
            const focaveis = $$(SELETOR_FOCAVEL, camadaAberta).filter(
                (el) => el.offsetParent !== null
            );
            if (focaveis.length === 0) return;

            const primeiro = focaveis[0];
            const ultimo = focaveis[focaveis.length - 1];

            if (evento.shiftKey && document.activeElement === primeiro) {
                evento.preventDefault();
                ultimo.focus();
            } else if (!evento.shiftKey && document.activeElement === ultimo) {
                evento.preventDefault();
                primeiro.focus();
            }
        }
    });

    /* ---------- Carrinho ---------- */

    const elCarrinho = $('#carrinho');
    const elItens = $('#carrinho-itens');
    const elTotal = $('#carrinho-total');
    const elContador = $('#contador-carrinho');

    /** @type {{nome: string, preco: number, qtd: number}[]} */
    let carrinho = storage.ler().filter(
        (item) =>
            item &&
            typeof item.nome === 'string' &&
            Number.isFinite(Number(item.preco)) &&
            Number.isFinite(Number(item.qtd))
    );

    function adicionarItem(nome, preco, silencioso) {
        const existente = carrinho.find((item) => item.nome === nome);
        if (existente) {
            existente.qtd += 1;
        } else {
            carrinho.push({ nome, preco, qtd: 1 });
        }

        // O kit do diagnóstico adiciona vários itens de uma vez:
        // quem chamou cuida de atualizar e avisar uma única vez.
        if (silencioso) return;

        atualizarCarrinho();
        toast(`${nome} adicionado ao carrinho`);
    }

    function alterarQuantidade(indice, delta) {
        const item = carrinho[indice];
        if (!item) return;

        item.qtd += delta;
        if (item.qtd <= 0) carrinho.splice(indice, 1);
        atualizarCarrinho();
    }

    function removerItem(indice) {
        carrinho.splice(indice, 1);
        atualizarCarrinho();
    }

    function totalCarrinho() {
        return carrinho.reduce((soma, item) => soma + item.preco * item.qtd, 0);
    }

    function atualizarCarrinho() {
        const unidades = carrinho.reduce((soma, item) => soma + item.qtd, 0);
        elContador.textContent = String(unidades);
        elTotal.textContent = moeda.format(totalCarrinho());

        elItens.textContent = '';

        if (carrinho.length === 0) {
            const vazio = document.createElement('p');
            vazio.className = 'carrinho__vazio';
            vazio.textContent = 'Seu carrinho está vazio.';
            elItens.appendChild(vazio);
            storage.gravar(carrinho);
            return;
        }

        // Montado via DOM (e não innerHTML) para não injetar texto do produto como HTML.
        carrinho.forEach((item, indice) => {
            const linha = document.createElement('div');
            linha.className = 'item-carrinho';

            const nome = document.createElement('span');
            nome.className = 'item-carrinho__nome';
            nome.textContent = item.nome;

            const preco = document.createElement('span');
            preco.className = 'item-carrinho__preco';
            preco.textContent = moeda.format(item.preco * item.qtd);

            const qtd = document.createElement('div');
            qtd.className = 'qtd';

            const menos = document.createElement('button');
            menos.type = 'button';
            menos.textContent = '−';
            menos.setAttribute('aria-label', `Diminuir quantidade de ${item.nome}`);
            menos.addEventListener('click', () => alterarQuantidade(indice, -1));

            const valor = document.createElement('span');
            valor.textContent = String(item.qtd);

            const mais = document.createElement('button');
            mais.type = 'button';
            mais.textContent = '+';
            mais.setAttribute('aria-label', `Aumentar quantidade de ${item.nome}`);
            mais.addEventListener('click', () => alterarQuantidade(indice, 1));

            qtd.append(menos, valor, mais);

            const remover = document.createElement('button');
            remover.type = 'button';
            remover.className = 'btn-remover';
            remover.textContent = 'Remover';
            remover.setAttribute('aria-label', `Remover ${item.nome} do carrinho`);
            remover.addEventListener('click', () => removerItem(indice));

            linha.append(nome, preco, qtd, remover);
            elItens.appendChild(linha);
        });

        storage.gravar(carrinho);
    }

    $('#abrir-carrinho').addEventListener('click', () => abrirCamada(elCarrinho));

    const pedido = document.createElement('dialog');
    pedido.className = 'pedido';
    pedido.setAttribute('aria-labelledby', 'pedido-titulo');
    document.body.append(pedido);
    $('#btn-finalizar').addEventListener('click', () => {
        if (!carrinho.length) return toast('Seu carrinho está vazio.');
        fecharCamada();
        pedido.innerHTML = `
            <p class="eyebrow">Simulação · Sem cobrança</p>
            <h2 id="pedido-titulo">Separação do pedido</h2>
            <p>Confira os produtos e marque cada item separado.</p>
            <div class="conferencia"></div>
            <p class="quiz__total"><span>Total</span><span>${moeda.format(totalCarrinho())}</span></p>
            <p role="status"></p>
            <button class="btn btn--primario btn--bloco" disabled>Concluir separação</button>
            <button class="btn btn--secundario btn--bloco">Voltar ao carrinho</button>`;
        const [concluir, voltar] = $$('button', pedido);
        const status = $('[role=status]', pedido);
        function conferir() {
            const quantidade = $$('input:checked', pedido).length;
            status.textContent = quantidade + ' de ' + carrinho.length + ' itens conferidos';
            concluir.disabled = quantidade !== carrinho.length;
        }
        carrinho.forEach(item => {
            const linha = document.createElement('label');
            const check = document.createElement('input');
            check.type = 'checkbox';
            check.onchange = conferir;
            linha.append(check, item.qtd + ' × ' + item.nome);
            $('.conferencia', pedido).append(linha);
        });
        conferir();
        voltar.onclick = () => { pedido.close(); abrirCamada(elCarrinho); };
        concluir.onclick = () => {
            carrinho = [];
            atualizarCarrinho();
            $('#pedido-titulo').textContent = 'Pedido pronto para entrega';
            $('h2 + p', pedido).textContent = 'Simulação concluída. Nenhuma compra foi realizada.';
            $$('input', pedido).forEach(input => { input.disabled = true; });
            concluir.hidden = true;
            voltar.textContent = 'Encerrar demonstração';
            voltar.onclick = () => pedido.close();
            voltar.focus();
        };
        pedido.showModal();
    });

    /* ---------- Catálogo: detalhes e adicionar ---------- */

    let produtoNoModal = null;

    function abrirModalProduto(dados) {
        produtoNoModal = dados;
        $('#modal-titulo').textContent = dados.nome;
        $('#modal-categoria').textContent = dados.categoria;
        $('#modal-ingredientes').textContent = `Ingredientes: ${dados.ingredientes}`;
        abrirCamada(modalProduto);
    }

    function lerProduto(card) {
        return {
            nome: card.dataset.nome,
            categoria: card.dataset.categoria,
            preco: Number.parseFloat(card.dataset.preco),
            ingredientes: card.dataset.ingredientes
        };
    }

    const grade = $('#grid-produtos');
    const produtos = $$('.card-produto', grade);
    const busca = $('#busca');
    const ordenar = $('#ordem');
    const filtros = $$('.filtros button');
    const normalizar = texto => texto.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    function filtrar() {
        const grupo = filtros.find(btn => btn.getAttribute('aria-pressed') === 'true').textContent;
        const termos = normalizar(busca.value.trim()).split(/\s+/);
        const direcao = Number(ordenar.value);
        let total = 0;
        const lista = produtos.slice();
        if (direcao) lista.sort((a,b) => direcao * (a.dataset.preco - b.dataset.preco));
        for (const card of lista) {
            const {nome, categoria, ingredientes} = card.dataset;
            const texto = normalizar([nome, categoria, ingredientes].join(' '));
            const incluir = grupo === 'Todos' || card.dataset.grupo === grupo ||
                (grupo === 'Novidades' && card.querySelector('.eyebrow'));
            card.hidden = !incluir || !termos.every(termo => texto.includes(termo));
            if (!card.hidden) total++;
            grade.append(card);
        }
        $('#contagem').textContent = !total ? 'Nenhum produto encontrado.' :
            total === 1 ? '1 produto' : total + ' produtos';
        $('#limpar').hidden = !busca.value && !direcao && grupo === 'Todos';
    }
    filtros.forEach(btn => btn.onclick = () => {
        filtros.forEach(outro => outro.setAttribute('aria-pressed', String(btn === outro)));
        filtrar();
    });
    busca.oninput = ordenar.onchange = filtrar;
    $('#limpar').onclick = () => {
        busca.value = '';
        ordenar.value = '0';
        filtros[0].click();
        busca.focus();
    };
    filtrar();

    // Um único ouvinte delegado cobre todos os cards do catálogo.
    $('#grid-produtos').addEventListener('click', (evento) => {
        const gatilho = evento.target.closest('[data-acao]');
        if (!gatilho) return;

        const card = gatilho.closest('.card-produto');
        if (!card) return;

        const produto = lerProduto(card);

        if (gatilho.dataset.acao === 'detalhes') {
            abrirModalProduto(produto);
        } else if (gatilho.dataset.acao === 'adicionar') {
            adicionarItem(produto.nome, produto.preco);
        }
    });

    $('#modal-adicionar').addEventListener('click', () => {
        if (!produtoNoModal) return;
        adicionarItem(produtoNoModal.nome, produtoNoModal.preco);
        fecharCamada();
    });

    /* ---------- Diagnóstico capilar ---------- */

    /* Catálogo em forma de dados: o quiz só recomenda produtos que existem de fato. */
    const PRODUTOS = {
        brisa: { nome: 'Florae Brisa Botânica', categoria: 'Spray revitalizante', preco: 45.90 },
        orvalho: { nome: 'Florae Orvalho Dourado', categoria: 'Óleo capilar', preco: 54.90 },
        shampoo: { nome: 'Florae Raiz Viva', categoria: 'Shampoo', preco: 59.90, passo: 'Lavagem' },
        condicionador: { nome: 'Florae Jardim Suave', categoria: 'Condicionador', preco: 52.90, passo: 'Condicionamento' },
        mascara: { nome: 'Florae Hidratação Botânica', categoria: 'Máscara hidratante', preco: 69.90, passo: 'Tratamento profundo' },
        creme: { nome: 'Florae Definição Natural', categoria: 'Creme de pentear', preco: 49.90, passo: 'Finalização' },
        serum: { nome: 'Gotas de Florae', categoria: 'Sérum capilar reparador', preco: 49.90, passo: 'Selagem das pontas' },
        tonico: { nome: 'Florae Raízes Renovadas', categoria: 'Tônico revitalizante', preco: 69.90, passo: 'Cuidado da raiz' },
        esfoliante: { nome: 'Florae Purificação Natural', categoria: 'Esfoliante para o couro cabeludo', preco: 52.90, passo: 'Detox semanal' }
    };

    /* Cada resposta soma pontos a produtos. O kit final são os mais pontuados. */
    const PERGUNTAS = [
        {
            id: 'tipo',
            titulo: 'Qual é o seu tipo de cabelo?',
            opcoes: [
                { valor: 'liso', rotulo: 'Liso', icone: '💧', pesos: { serum: 2, tonico: 1, esfoliante: 1 } },
                { valor: 'ondulado', rotulo: 'Ondulado', icone: '🌊', pesos: { creme: 2, mascara: 1, serum: 1 } },
                { valor: 'cacheado', rotulo: 'Cacheado', icone: '🌀', pesos: { creme: 3, mascara: 2 } },
                { valor: 'crespo', rotulo: 'Crespo', icone: '✨', pesos: { creme: 3, mascara: 3, serum: 1 } }
            ]
        },
        {
            id: 'preocupacao',
            titulo: 'O que mais te incomoda hoje?',
            opcoes: [
                { valor: 'quebra', rotulo: 'Quebra e pontas duplas', icone: '💔', pesos: { mascara: 3, serum: 3, tonico: 1 } },
                { valor: 'ressecamento', rotulo: 'Ressecamento e falta de brilho', icone: '🍂', pesos: { mascara: 4, serum: 2 } },
                { valor: 'frizz', rotulo: 'Frizz e falta de definição', icone: '🌬️', pesos: { creme: 4, serum: 2 } },
                { valor: 'queda', rotulo: 'Queda e pouco volume na raiz', icone: '🌱', pesos: { tonico: 4, esfoliante: 2 } }
            ]
        },
        {
            id: 'raiz',
            titulo: 'Como fica a sua raiz entre as lavagens?',
            opcoes: [
                { valor: 'seca', rotulo: 'Seca, repuxando', icone: '🏜️', pesos: { mascara: 2, tonico: 1 } },
                { valor: 'normal', rotulo: 'Equilibrada', icone: '⚖️', pesos: { serum: 1 } },
                { valor: 'oleosa', rotulo: 'Oleosa em 1 ou 2 dias', icone: '💦', pesos: { esfoliante: 4, tonico: 2 } }
            ]
        },
        {
            id: 'quimica',
            titulo: 'Seu cabelo tem alguma química?',
            opcoes: [
                { valor: 'nenhuma', rotulo: 'Nenhuma, é natural', icone: '🌿', pesos: { tonico: 1 } },
                { valor: 'coloracao', rotulo: 'Coloração ou tintura', icone: '🎨', pesos: { mascara: 2, serum: 2 } },
                { valor: 'descoloracao', rotulo: 'Descoloração ou luzes', icone: '⚡', pesos: { mascara: 3, serum: 3 } },
                { valor: 'alisamento', rotulo: 'Alisamento ou relaxamento', icone: '🔥', pesos: { mascara: 3, serum: 2, tonico: 1 } }
            ]
        }
    ];

    const PERFIL_TIPO = {
        liso: 'liso',
        ondulado: 'ondulado',
        cacheado: 'cacheado',
        crespo: 'crespo'
    };

    const PERFIL_FOCO = {
        quebra: 'que pede reconstrução das pontas',
        ressecamento: 'com sede de hidratação',
        frizz: 'em busca de definição e controle do frizz',
        queda: 'com foco no cuidado da raiz'
    };

    const quiz = $('#quiz');
    const palco = $('#quiz-palco');
    const barra = $('#quiz-barra');
    const contador = $('#quiz-contador');
    const navegacao = $('#quiz-navegacao');
    const progresso = $('#quiz-progresso');
    const btnVoltar = $('#quiz-voltar');
    const btnAvancar = $('#quiz-avancar');

    const respostas = {};
    let etapa = 0;

    let temporizador;
    function renderizarEtapa() {
        clearTimeout(temporizador);
        const pergunta = PERGUNTAS[etapa];

        progresso.hidden = false;
        navegacao.hidden = false;
        quiz.classList.remove('quiz--resultado');

        barra.style.width = ((etapa + 1) / PERGUNTAS.length) * 100 + '%';
        contador.textContent = `Pergunta ${etapa + 1} de ${PERGUNTAS.length}`;

        palco.textContent = '';

        const titulo = document.createElement('h3');
        titulo.className = 'quiz__pergunta';
        titulo.textContent = pergunta.titulo;
        palco.appendChild(titulo);

        const lista = document.createElement('div');
        lista.className = 'quiz__opcoes';

        pergunta.opcoes.forEach((opcao) => {
            const botao = document.createElement('button');
            botao.type = 'button';
            botao.className = 'quiz__opcao';

            const escolhida = respostas[pergunta.id] === opcao.valor;
            botao.setAttribute('aria-pressed', String(escolhida));
            if (escolhida) botao.classList.add('is-escolhida');

            const icone = document.createElement('span');
            icone.className = 'quiz__opcao-icone';
            icone.setAttribute('aria-hidden', 'true');
            icone.textContent = opcao.icone;

            const rotulo = document.createElement('span');
            rotulo.textContent = opcao.rotulo;

            botao.append(icone, rotulo);

            botao.addEventListener('click', () => {
                respostas[pergunta.id] = opcao.valor;

                $$('.quiz__opcao', lista).forEach((b) => {
                    b.classList.remove('is-escolhida');
                    b.setAttribute('aria-pressed', 'false');
                });
                botao.classList.add('is-escolhida');
                botao.setAttribute('aria-pressed', 'true');
                btnAvancar.disabled = false;

                // Escolheu: o quiz segue sozinho, sem exigir um segundo clique.
                clearTimeout(temporizador);
                temporizador = setTimeout(avancar, 280);
            });

            lista.appendChild(botao);
        });

        palco.appendChild(lista);

        btnVoltar.hidden = etapa === 0;
        btnAvancar.disabled = !respostas[pergunta.id];
        btnAvancar.textContent =
            etapa === PERGUNTAS.length - 1 ? 'Ver meu kit ideal' : 'Continuar';
    }

    // A Flora reconhece termos do catálogo no navegador. O relato não é salvo.
    const flora = $('#flora');
    const relato = $('#relato');
    const exemplo = 'Meu cabelo é cacheado, tenho frizz e quero gastar até R$ 170.';
    $('#exemplo').onclick = () => {
        relato.value = exemplo;
        relato.focus();
    };

    const termos = {
        tipo: { cacheado: /cach[oe]|cachead/, crespo: /cresp/, ondulado: /ondulad|ondas/, liso: /lis[oa]\b/ },
        preocupacao: {
            frizz: /friz|defini|arrepiad/, ressecamento: /resseca|sem brilho|hidrat|secos?\b/,
            quebra: /quebr|pontas duplas|danific/, queda: /queda|caindo|pouco volume/
        },
        raiz: { oleosa: /oleos/, seca: /raiz seca|repuxando/, normal: /equilibrad|raiz normal/ },
        quimica: { nenhuma: /sem quimica|natural\b/, descoloracao: /descolor|luzes|mechas/,
            coloracao: /coloracao|tintura|pintad/, alisamento: /alisamento|progressiva|relaxamento/ }
    };

    flora.onsubmit = (event) => {
        event.preventDefault();
        const texto = relato.value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        const limite = texto.match(/(?:r\$|ate|orcamento(?: de)?|gastar)\s*(?:r\$\s*)?(\d+(?:[.,]\d{1,2})?)\b/) ||
            texto.match(/(\d+(?:[.,]\d{1,2})?)\s*reais/);
        const aviso = $('#aviso-flora');
        aviso.textContent = '';
        const dados = {};
        for (const [campo, opcoes] of Object.entries(termos)) {
            const frase = texto.replace(/(?:sem|nao tenho) (?:frizz|queda|quebra|ressecamento|oleosidade)\b/g, '');
            const match = Object.keys(opcoes).find(chave => opcoes[chave].test(frase));
            if (match) dados[campo] = match;
        }
        if (!dados.tipo || !dados.preocupacao) {
            aviso.textContent = !dados.tipo ? 'Seu cabelo é liso, ondulado, cacheado ou crespo? Inclua o tipo na frase.' :
                'Inclua uma prioridade na frase, como frizz, ressecamento, quebra ou queda.';
            return;
        }
        const teto = limite ? Math.round(Number(limite[1].replace(',', '.')) * 100) : Infinity;
        if (!limite && /r\$|reais|orcamento|gastar|ate \d/.test(texto)) {
            aviso.textContent = 'Escreva o limite no formato “até R$ 170”.';
            return;
        }
        const kit = calcularKit(dados, teto);
        if (!kit.length) {
            aviso.textContent = 'Nenhum item recomendado cabe nesse valor. O menor preço do catálogo é R$ 41,90.';
            return;
        }
        renderizarResultado(dados, teto);
    };

    const ordem = ['esfoliante', 'shampoo', 'equilibrio', 'mascara', 'manga', 'mata', 'condicionador', 'aveia', 'rosas', 'tonico', 'creme', 'coco', 'mousse', 'aloe', 'brisa', 'serum', 'orvalho'];
    const motivos = {
        brisa: 'Revitalização entre lavagens', orvalho: 'Acabamento das pontas',
        shampoo: 'Limpeza dos fios e da raiz', condicionador: 'Desembaraço depois da lavagem',
        mascara: 'Hidratação do comprimento', creme: 'Definição e controle do frizz',
        serum: 'Brilho e acabamento das pontas', tonico: 'Cuidado da raiz', esfoliante: 'Limpeza do couro cabeludo'
    };

    // Os dados dos lançamentos vêm dos mesmos cards usados no carrinho.
    const lancamentos = {
        equilibrio: [1, 'Limpeza da raiz'], aveia: [2, 'Condicionamento dos fios'],
        manga: [4, 'Nutrição do comprimento'], mata: [5, 'Cuidado dos fios quebradiços'],
        mousse: [8, 'Modelagem das ondas'], aloe: [9, 'Definição dos cachos'],
        coco: [12, 'Finalização sem enxágue'], rosas: [17, 'Desembaraço dos fios']
    };
    for (const [id, [numero, motivo]] of Object.entries(lancamentos)) {
        PRODUTOS[id] = lerProduto($('img[src="linha/' + numero + '.webp"]').closest('article'));
        motivos[id] = motivo;
    }
    function calcularKit(dados, teto) {
        const pontos = {};

        PERGUNTAS.forEach((pergunta) => {
            const opcao = pergunta.opcoes.find((o) => o.valor === dados[pergunta.id]);
            if (!opcao) return;
            Object.keys(opcao.pesos).forEach((id) => {
                pontos[id] = (pontos[id] || 0) + opcao.pesos[id];
            });
        });

        // Shampoo e condicionador são a base de qualquer rotina.
        const base = [dados.raiz === 'oleosa' ? 'equilibrio' : 'shampoo',
            dados.raiz === 'seca' ? 'aveia' : 'condicionador'];
        if (dados.preocupacao === 'frizz' && dados.tipo === 'ondulado') pontos.mousse = 8;
        if (dados.preocupacao === 'frizz' && dados.tipo === 'crespo') pontos.aloe = 8;
        if (dados.preocupacao === 'quebra') { delete pontos.mascara; pontos.mata = 9; }
        if (dados.preocupacao === 'ressecamento' && dados.raiz === 'seca') {
            delete pontos.mascara;
            pontos.manga = 10;
        }

        if (dados.preocupacao === 'frizz') pontos.brisa = 3;
        if (dados.preocupacao === 'ressecamento') pontos.orvalho = 3;
        const tratamentos = Object.keys(pontos)
            .filter((id) => base.indexOf(id) === -1)
            .sort((a, b) => pontos[b] - pontos[a])
            .slice(0, 2);

        // Se o kit completo não couber, priorize o cuidado solicitado.
        const candidatos = base.concat(tratamentos);
        const custo = id => Math.round(PRODUTOS[id].preco * 100);
        if (candidatos.reduce((s, id) => s + custo(id), 0) > teto) {
            const foco = { frizz: 'creme', ressecamento: 'mascara', quebra: 'serum', queda: 'tonico' };
            if (dados.preocupacao === "ressecamento" && teto < custo("mascara")) candidatos.unshift("orvalho");
            candidatos.unshift(foco[dados.preocupacao]);
            if (dados.preocupacao === 'frizz') candidatos.push('brisa', 'rosas');
            if (dados.preocupacao === 'ressecamento') candidatos.push('orvalho', 'coco');
        }
        const kit = new Set();
        for (const id of candidatos) {
            if (!kit.has(id) && custo(id) <= teto && kit.size < 4) {
                kit.add(id);
                teto -= custo(id);
            }
        }
        return ordem.filter(id => kit.has(id));
    }

    function renderizarResultado(dados = respostas, teto = Infinity) {
        const kit = calcularKit(dados, teto);
        flora.hidden = true;
        quiz.scrollIntoView({block: 'start'});
        const total = kit.reduce((soma, id) => soma + PRODUTOS[id].preco, 0);

        progresso.hidden = true;
        navegacao.hidden = true;
        quiz.classList.add('quiz--resultado');

        palco.textContent = '';

        const selo = document.createElement('p');
        selo.className = 'eyebrow';
        selo.textContent = 'Florae Cosméticos  ·  Cartão de cuidados';

        const titulo = document.createElement('h3');
        titulo.className = 'quiz__pergunta';
        titulo.textContent = 'Sua rotina Florae';

        const perfil = document.createElement('p');
        perfil.className = 'quiz__perfil';
        perfil.textContent =
            `Cabelo ${PERFIL_TIPO[dados.tipo]} ${PERFIL_FOCO[dados.preocupacao]}. ` +
            `${Number.isFinite(teto) ? 'Limite de ' + moeda.format(teto / 100) + '.' : ''}`;

        palco.append(selo, titulo, perfil);

        const lista = document.createElement('ol');
        lista.className = 'quiz__kit';

        kit.forEach((id, indice) => {
            const produto = PRODUTOS[id];

            const item = document.createElement('li');
            item.className = 'quiz__kit-item';

            const passo = document.createElement('span');
            passo.className = 'quiz__kit-passo';
            passo.textContent = String(indice + 1);

            const texto = document.createElement('div');
            texto.className = 'quiz__kit-texto';

            const nome = document.createElement('strong');
            nome.textContent = produto.nome;

            const detalhe = document.createElement('span');
            detalhe.className = 'quiz__kit-detalhe';
            detalhe.textContent = `${produto.categoria} · ${motivos[id]}`;

            texto.append(nome, detalhe);

            const preco = document.createElement('span');
            preco.className = 'quiz__kit-preco';
            preco.textContent = moeda.format(produto.preco);

            const foto = $$('.card-produto').find(card => card.dataset.nome === produto.nome).querySelector('img').cloneNode();
            foto.alt = '';
            foto.loading = 'eager';
            passo.append(foto);
            item.append(passo, texto, preco);
            lista.appendChild(item);
        });

        palco.appendChild(lista);

        const rodape = document.createElement('div');
        rodape.className = 'quiz__resultado-rodape';

        const linhaTotal = document.createElement('p');
        linhaTotal.className = 'quiz__total';

        const rotuloTotal = document.createElement('span');
        rotuloTotal.textContent = 'Total do kit';
        const valorTotal = document.createElement('span');
        valorTotal.textContent = moeda.format(total);
        linhaTotal.append(rotuloTotal, valorTotal);

        const acoes = document.createElement('div');
        acoes.className = 'quiz__acoes';

        const btnKit = document.createElement('button');
        btnKit.type = 'button';
        btnKit.className = 'btn btn--primario';
        btnKit.textContent = 'Adicionar kit ao carrinho';
        btnKit.addEventListener('click', () => {
            kit.forEach((id) => adicionarItem(PRODUTOS[id].nome, PRODUTOS[id].preco, true));
            atualizarCarrinho();
            abrirCamada(elCarrinho);
        });

        const btnRefazer = document.createElement('button');
        btnRefazer.type = 'button';
        btnRefazer.className = 'btn btn--secundario';
        btnRefazer.textContent = 'Refazer diagnóstico';
        btnRefazer.addEventListener('click', () => {
            PERGUNTAS.forEach((p) => { delete respostas[p.id]; });
            flora.hidden = false;
            etapa = 0;
            quiz.scrollIntoView({block: 'start'});
            renderizarEtapa();
        });

        const imprimir = document.createElement('button');
        imprimir.type = 'button';
        imprimir.className = 'btn btn--secundario';
        imprimir.textContent = 'Imprimir ou salvar PDF';
        imprimir.onclick = () => {
            const cartao = palco.cloneNode(true);
            cartao.id = 'cartao-flora';
            $('.quiz__acoes', cartao).remove();
            document.body.append(cartao);
            window.print();
            cartao.remove();
        };
        const nota = document.createElement('small');
        nota.textContent = 'Projeto educacional · Espro. Sugestão cosmética simulada. Consulte o rótulo de cada produto antes do uso.';
        acoes.append(btnKit, imprimir, btnRefazer);
        rodape.append(linhaTotal, acoes, nota);
        palco.appendChild(rodape);
    }

    function avancar() {
        clearTimeout(temporizador);
        if (!respostas[PERGUNTAS[etapa].id]) return;

        if (etapa === PERGUNTAS.length - 1) {
            renderizarResultado();
            return;
        }

        etapa += 1;
        renderizarEtapa();
    }

    btnAvancar.addEventListener('click', avancar);

    btnVoltar.addEventListener('click', () => {
        if (etapa === 0) return;
        etapa -= 1;
        renderizarEtapa();
    });

    renderizarEtapa();

    /* ---------- Newsletter ---------- */

    const formNewsletter = $('#form-newsletter');
    const avisoNewsletter = $('#aviso-newsletter');
    const emailValido = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

    formNewsletter.addEventListener('submit', (evento) => {
        evento.preventDefault();

        const campo = $('#email-newsletter');
        const email = campo.value.trim();

        if (!emailValido.test(email)) {
            avisoNewsletter.classList.add('is-erro');
            avisoNewsletter.textContent = 'Digite um e-mail válido para continuar.';
            campo.focus();
            return;
        }

        avisoNewsletter.classList.remove('is-erro');
        avisoNewsletter.textContent = 'Pronto! Você receberá as novidades da Florae. 🌿';
        formNewsletter.reset();
    });

    /* ---------- Menu mobile ---------- */

    const btnMenu = $('#btn-menu');
    const nav = $('#nav-principal');

    btnMenu.addEventListener('click', () => {
        const aberto = btnMenu.getAttribute('aria-expanded') === 'true';
        btnMenu.setAttribute('aria-expanded', String(!aberto));
        nav.classList.toggle('is-aberto', !aberto);
    });

    nav.addEventListener('click', (evento) => {
        if (evento.target.tagName === 'A') {
            btnMenu.setAttribute('aria-expanded', 'false');
            nav.classList.remove('is-aberto');
        }
    });

    /* ---------- Cabeçalho ao rolar ---------- */

    const cabecalho = $('#cabecalho');

    const aoRolar = () => {
        cabecalho.classList.toggle('is-rolado', window.scrollY > 12);
    };

    window.addEventListener('scroll', aoRolar, { passive: true });
    aoRolar();

    /* ---------- Link ativo na navegação ---------- */

    const secoes = $$('main section[id]');
    const links = new Map(
        $$('.nav a[href^="#"]').map((a) => [a.getAttribute('href').slice(1), a])
    );

    if ('IntersectionObserver' in window && secoes.length) {
        const observadorNav = new IntersectionObserver(
            (entradas) => {
                entradas.forEach((entrada) => {
                    const link = links.get(entrada.target.id);
                    if (!link) return;
                    if (entrada.isIntersecting) {
                        links.forEach((outro) => outro.classList.remove('is-ativo'));
                        link.classList.add('is-ativo');
                    }
                });
            },
            { rootMargin: '-45% 0px -50% 0px' }
        );

        secoes.forEach((secao) => observadorNav.observe(secao));
    }

    /* ---------- Revelação ao rolar ---------- */

    const elementosRevelar = $$('.revelar');
    const semAnimacao = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (semAnimacao || !('IntersectionObserver' in window)) {
        elementosRevelar.forEach((el) => el.classList.add('is-visivel'));
    } else {
        const observador = new IntersectionObserver(
            (entradas, obs) => {
                entradas.forEach((entrada) => {
                    if (!entrada.isIntersecting) return;
                    entrada.target.classList.add('is-visivel');
                    obs.unobserve(entrada.target);
                });
            },
            { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
        );

        elementosRevelar.forEach((el) => observador.observe(el));
    }

    /* ---------- Carrossel de modelos ---------- */

    const carrossel = $('#carrossel');

    if (carrossel) {
        const slides = $$('.slide', carrossel);
        const pontos = $('#carrossel-pontos');
        const total = slides.length;

        /* Deslocamento e escala por distância até o slide central.
           Só a central e uma vizinha de cada lado ficam em cena: com 4 modelos,
           mostrar a de distância 2 deixaria a composição torta. */
        const POSICOES = [
            { x: 0, escala: 1, opacidade: 1, z: 30 },
            { x: 78, escala: .8, opacidade: .8, z: 20 }
        ];

        let ativa = 0;
        let timerAuto = null;

        /** Distância mais curta de i até a slide ativa, no anel de `total` itens. */
        function distancia(i) {
            let d = i - ativa;
            if (d > total / 2) d -= total;
            if (d < -total / 2) d += total;
            return d;
        }

        function posicionar() {
            slides.forEach((slide, i) => {
                const d = distancia(i);
                const passo = POSICOES[Math.min(Math.abs(d), POSICOES.length - 1)];
                const sinal = d < 0 ? -1 : 1;
                const fora = Math.abs(d) >= POSICOES.length;

                slide.style.setProperty('--x', `${sinal * passo.x}%`);
                slide.style.setProperty('--escala', passo.escala);
                slide.style.setProperty('--opacidade', fora ? 0 : passo.opacidade);
                slide.style.setProperty('--z', passo.z);

                slide.classList.toggle('is-ativa', d === 0);
                slide.classList.toggle('is-vizinho', d !== 0 && !fora);
                slide.classList.toggle('is-oculta', fora);

                // Só a slide em foco é lida e navegável por teclado.
                slide.setAttribute('aria-hidden', String(d !== 0));
            });

            $$('.carrossel__ponto', pontos).forEach((ponto, i) => {
                ponto.classList.toggle('is-ativo', i === ativa);
                ponto.setAttribute('aria-selected', String(i === ativa));
                ponto.tabIndex = i === ativa ? 0 : -1;
            });
        }

        function irPara(indice) {
            ativa = (indice + total) % total;
            posicionar();
        }

        function proxima() { irPara(ativa + 1); }
        function anterior() { irPara(ativa - 1); }

        // Pontos de navegação
        slides.forEach((slide, i) => {
            const ponto = document.createElement('button');
            ponto.type = 'button';
            ponto.className = 'carrossel__ponto';
            ponto.setAttribute('role', 'tab');
            ponto.setAttribute('aria-label', `Modelo ${i + 1} de ${total}`);
            ponto.addEventListener('click', () => {
                irPara(i);
                pausar();
            });
            pontos.appendChild(ponto);

            // Clicar num vizinho traz ele para o centro.
            slide.addEventListener('click', () => {
                if (slide.classList.contains('is-ativa')) return;
                irPara(i);
                pausar();
            });
        });

        $('#carrossel-prox').addEventListener('click', () => { proxima(); pausar(); });
        $('#carrossel-ant').addEventListener('click', () => { anterior(); pausar(); });

        carrossel.addEventListener('keydown', (evento) => {
            if (evento.key === 'ArrowRight') { evento.preventDefault(); proxima(); pausar(); }
            if (evento.key === 'ArrowLeft') { evento.preventDefault(); anterior(); pausar(); }
        });

        // Arrastar com o dedo
        let toqueX = null;
        const palco = $('#carrossel-palco');

        palco.addEventListener('touchstart', (e) => {
            toqueX = e.changedTouches[0].clientX;
        }, { passive: true });

        palco.addEventListener('touchend', (e) => {
            if (toqueX === null) return;
            const delta = e.changedTouches[0].clientX - toqueX;
            if (Math.abs(delta) > 45) {
                if (delta < 0) proxima(); else anterior();
                pausar();
            }
            toqueX = null;
        }, { passive: true });

        /* ---- Autoplay ---- */

        function iniciar() {
            if (semAnimacao || timerAuto) return;
            timerAuto = setInterval(proxima, 4200);
        }

        function parar() {
            clearInterval(timerAuto);
            timerAuto = null;
        }

        /** Interação manual: para o rodízio e retoma depois de uma pausa. */
        let timerRetomada;
        function pausar() {
            parar();
            clearTimeout(timerRetomada);
            timerRetomada = setTimeout(iniciar, 9000);
        }

        carrossel.addEventListener('mouseenter', parar);
        carrossel.addEventListener('mouseleave', iniciar);
        carrossel.addEventListener('focusin', parar);
        carrossel.addEventListener('focusout', iniciar);

        document.addEventListener('visibilitychange', () => {
            if (document.hidden) parar(); else iniciar();
        });

        posicionar();

        // Só roda enquanto a seção estiver na tela.
        if ('IntersectionObserver' in window) {
            new IntersectionObserver((entradas) => {
                entradas.forEach((e) => { if (e.isIntersecting) iniciar(); else parar(); });
            }, { threshold: 0.25 }).observe(carrossel);
        } else {
            iniciar();
        }
    }

    /* ---------- Vídeo do hero ---------- */

    const heroVideo = $('#hero-video');

    if (heroVideo) {
        if (semAnimacao) {
            // Movimento contínuo em tela cheia: fica no poster estático.
            heroVideo.removeAttribute('autoplay');
            heroVideo.pause();
        } else {
            // Alguns navegadores recusam o autoplay; o poster continua no lugar.
            const tocar = heroVideo.play();
            if (tocar && typeof tocar.catch === 'function') tocar.catch(() => {});

            // Não gasta CPU/bateria enquanto o hero está fora da tela.
            if ('IntersectionObserver' in window) {
                const observadorVideo = new IntersectionObserver(
                    (entradas) => {
                        entradas.forEach((entrada) => {
                            if (entrada.isIntersecting) {
                                const p = heroVideo.play();
                                if (p && typeof p.catch === 'function') p.catch(() => {});
                            } else {
                                heroVideo.pause();
                            }
                        });
                    },
                    { threshold: 0.1 }
                );
                observadorVideo.observe(heroVideo);
            }
        }
    }

    /* ---------- Ano do rodapé ---------- */

    $('#ano-atual').textContent = String(new Date().getFullYear());

    /* ---------- Início ---------- */

    atualizarCarrinho();
})();
