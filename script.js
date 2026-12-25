// script.js — Versión 2026 con porcentajes, diagnósticos agrupados,
// toggle de gravedad y selector de meses en el gráfico de evolución.

// ================= HELPERS NUMÉRICOS =================
// Convierte cualquier valor a número seguro (undefined/null/""/string → 0)
function num(v) {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
}

// Suma un campo numérico sobre un array de registros
function sumField(arr, campo) {
    return arr.reduce((s, d) => s + num(d[campo]), 0);
}

// ================= ESTADO GLOBAL =================
let allData = [];
let filteredData = [];

let chartEvolucion = null;
let chartGravedad = null;
let chartVentilatorio = null;
let chartDiagnosticos = null;
let chartRendimiento = null;

let categoriaGravedad = 'all'; // 'all' | 'leve' | 'mod' | 'sev'
let mesesEvolucion = [];       // [] = usar meses del filtro global

// Orden canónico de los 12 meses (para ordenar cronológicamente)
const MESES_CANON = ['ENERO','FEBRERO','MARZO','ABRIL','MAYO','JUNIO','JULIO','AGOSTO','SEPTIEMBRE','OCTUBRE','NOVIEMBRE','DICIEMBRE'];

// Array que se llena dinámicamente con los meses presentes en data.js,
// ordenados cronológicamente según MESES_CANON.
let MESES_ORDEN = [...MESES_CANON]; // valor por defecto hasta que se carguen los datos

// Agrupación de diagnósticos (para unificar los que son el mismo espectro clínico)
const AGRUPACION_DIAG = {
    'ACV':                  ['ACV'],
    'IRA / NAC / NEUMONÍA': ['IRA','NAC','NEUMONIA','NEUMONÍA'],
    'SHOCK':                ['SHOCK'],
    'ANGINA':               ['ANGINA'],
    'IAM / SCA':            ['IAM','SCA']
};

// Devuelve el nombre agrupado a partir del nombre original
function agruparDiagnostico(nombreOriginal) {
    const nom = String(nombreOriginal).trim().toUpperCase();
    for (const grupo in AGRUPACION_DIAG) {
        if (AGRUPACION_DIAG[grupo].some(k => nom === k || nom.includes(k))) {
            return grupo;
        }
    }
    return null;
}

// ================= ARRANQUE =================
document.addEventListener('DOMContentLoaded', function() {
    if (typeof data === 'undefined') {
        document.body.innerHTML = '<h1 style="color:red;text-align:center;padding:50px;">❌ Error: No se encontraron datos.</h1>';
        return;
    }

   allData = data;
    filteredData = [...allData];

    // Recalcular MESES_ORDEN con los meses presentes en data.js (en orden cronológico)
    const mesesPresentes = [...new Set(allData.map(d => d.mes))];
    MESES_ORDEN = MESES_CANON.filter(m => mesesPresentes.includes(m));
    // Si por alguna razón hay un mes que no está en MESES_CANON, lo agregamos al final
    mesesPresentes.forEach(m => {
        if (!MESES_ORDEN.includes(m)) MESES_ORDEN.push(m);
    });

    populateModuloFilter();
    populateMesFilter();
    populateEvolucionMeses();

    // Listeners filtros globales
    document.querySelectorAll('.modulo-checkbox').forEach(cb => cb.addEventListener('change', updateDashboard));
    document.querySelectorAll('.mes-checkbox').forEach(cb => cb.addEventListener('change', updateDashboard));

    document.getElementById('diaFilter').addEventListener('input', function() {
        document.getElementById('diaValue').textContent = this.value;
        updateDashboard();
    });

    document.getElementById('resetFilters').addEventListener('click', resetFilters);

    document.getElementById('selectAllModulos').addEventListener('click', function() {
        document.querySelectorAll('.modulo-checkbox').forEach(cb => cb.checked = true);
        updateDashboard();
    });
    document.getElementById('deselectAllModulos').addEventListener('click', function() {
        document.querySelectorAll('.modulo-checkbox').forEach(cb => cb.checked = false);
        updateDashboard();
    });

    document.getElementById('selectAllMeses').addEventListener('click', function() {
        document.querySelectorAll('.mes-checkbox').forEach(cb => cb.checked = true);
        updateDashboard();
    });
    document.getElementById('deselectAllMeses').addEventListener('click', function() {
        document.querySelectorAll('.mes-checkbox').forEach(cb => cb.checked = false);
        updateDashboard();
    });

    // Listener del toggle de gravedad (dentro de DOMContentLoaded)
    const gravedadToggle = document.getElementById('gravedadToggle');
    if (gravedadToggle) {
        gravedadToggle.querySelectorAll('.gravedad-btn').forEach(btn => {
            btn.addEventListener('click', function() {
                gravedadToggle.querySelectorAll('.gravedad-btn').forEach(b => b.classList.remove('active'));
                this.classList.add('active');
                categoriaGravedad = this.dataset.cat;
                updateCharts();
            });
        });
    }

    updateDashboard();
});

// ================= POBLAR FILTROS =================
function populateModuloFilter() {
    const modulos = [...new Set(allData.map(d => d.modulo))].sort();
    const container = document.getElementById('moduloCheckboxes');
    container.innerHTML = '';
    modulos.forEach(modulo => {
        if (modulo === 'Gine') return;
        const label = document.createElement('label');
        label.className = 'checkbox-label';
        label.innerHTML = `
            <input type="checkbox" class="modulo-checkbox" value="${modulo}" checked>
            <span>${modulo}</span>
        `;
        container.appendChild(label);
    });
}

function populateMesFilter() {
    const container = document.getElementById('mesCheckboxes');
    container.innerHTML = '';
    MESES_ORDEN.forEach(mes => {
        const label = document.createElement('label');
        label.className = 'checkbox-label';
        label.innerHTML = `
            <input type="checkbox" class="mes-checkbox" value="${mes}" checked>
            <span>${mes}</span>
        `;
        container.appendChild(label);
    });
}

function populateEvolucionMeses() {
    const container = document.getElementById('evolucionMeses');
    if (!container) return;
    container.innerHTML = '';

    // Checkboxes de meses
    MESES_ORDEN.forEach(mes => {
        const label = document.createElement('label');
        label.className = 'checkbox-label';
        label.innerHTML = `
            <input type="checkbox" class="mes-ev-checkbox" value="${mes}">
            <span>${mes}</span>
        `;
        container.appendChild(label);
    });

    // Botones Todos / Ninguno
    const actions = document.createElement('div');
    actions.className = 'checkbox-actions';
    actions.style.marginLeft = 'auto';
    actions.innerHTML = `
        <button class="btn-small" id="evTodos">✅ Todos</button>
        <button class="btn-small" id="evNinguno">❌ Ninguno</button>
    `;
    container.appendChild(actions);

    // Listener de cada checkbox
    container.querySelectorAll('.mes-ev-checkbox').forEach(cb => {
        cb.addEventListener('change', function() {
            mesesEvolucion = Array.from(container.querySelectorAll('.mes-ev-checkbox:checked'))
                .map(c => c.value);
            updateCharts();
        });
    });

    // Botón Todos
    document.getElementById('evTodos').addEventListener('click', function() {
        container.querySelectorAll('.mes-ev-checkbox').forEach(cb => cb.checked = true);
        mesesEvolucion = [...MESES_ORDEN];
        updateCharts();
    });

    // Botón Ninguno
    document.getElementById('evNinguno').addEventListener('click', function() {
        container.querySelectorAll('.mes-ev-checkbox').forEach(cb => cb.checked = false);
        mesesEvolucion = [];
        updateCharts();
    });
}

// ================= SELECCIÓN DE FILTROS =================
function getSelectedModulos() {
    return Array.from(document.querySelectorAll('.modulo-checkbox:checked')).map(cb => cb.value);
}

function getSelectedMeses() {
    return Array.from(document.querySelectorAll('.mes-checkbox:checked')).map(cb => cb.value);
}

// ================= UPDATE GENERAL =================
function updateDashboard() {
    const selectedModulos = getSelectedModulos();
    const selectedMeses = getSelectedMeses();
    const diaMax = parseInt(document.getElementById('diaFilter').value);

    filteredData = allData.filter(d => {
        let match = true;
        if (selectedModulos.length > 0) match = match && selectedModulos.includes(d.modulo);
        if (selectedMeses.length > 0) match = match && selectedMeses.includes(d.mes);
        if (diaMax < 31) match = match && d.dia <= diaMax;
        return match;
    });

    updateKPIs();
    updateCharts();
    updateTable();
    updateDiagnosticos();
}

// ================= KPIs =================
function updateKPIs() {
    const total = sumField(filteredData, 'total');
    const promedio = filteredData.length > 0 ? Math.round(total / filteredData.length) : 0;
    const rendimientoPromedio = filteredData.length > 0 ?
        Math.round(filteredData.reduce((sum, d) => sum + num(d.rendimiento), 0) / filteredData.length) : 0;

    document.getElementById('kpiTotal').textContent = total;
    document.getElementById('kpiPromedio').textContent = promedio;
    document.getElementById('kpiRendimiento').textContent = rendimientoPromedio + '%';

    const modulosRendimiento = {};
    filteredData.forEach(d => {
        if (d.modulo === 'Gine') return;
        if (!modulosRendimiento[d.modulo]) modulosRendimiento[d.modulo] = [];
        modulosRendimiento[d.modulo].push(num(d.rendimiento));
    });

    let mejorModulo = '-';
    let mejorPromedio = -1;
    for (const [modulo, rendimientos] of Object.entries(modulosRendimiento)) {
        const promedioMod = rendimientos.reduce((a, b) => a + b, 0) / rendimientos.length;
        if (promedioMod > mejorPromedio) {
            mejorPromedio = promedioMod;
            mejorModulo = modulo;
        }
    }
    document.getElementById('kpiMejorModulo').textContent =
        mejorModulo + (mejorPromedio > 0 ? ' (' + Math.round(mejorPromedio) + '%)' : '');

    // KPIs ventilatorios como % de días-cama
    const totalDiasCama = sumField(filteredData, 'total');
    const o2   = sumField(filteredData, 'o2');
    const cnaf = sumField(filteredData, 'cnaf');
    const tqt  = sumField(filteredData, 'tqt');
    const vm   = sumField(filteredData, 'vm');

    const pct = (v) => totalDiasCama > 0 ? Math.round((v / totalDiasCama) * 100) + '%' : '0%';

    document.getElementById('kpiO2').textContent = pct(o2);
    document.getElementById('kpiCNAF').textContent = pct(cnaf);
    document.getElementById('kpiTQT').textContent = pct(tqt);
    document.getElementById('kpiVM').textContent = pct(vm);
}

// ================= GRÁFICOS =================
function updateCharts() {
    if (chartEvolucion)    { chartEvolucion.destroy();    chartEvolucion = null; }
    if (chartGravedad)     { chartGravedad.destroy();     chartGravedad = null; }
    if (chartVentilatorio) { chartVentilatorio.destroy(); chartVentilatorio = null; }
    if (chartDiagnosticos) { chartDiagnosticos.destroy(); chartDiagnosticos = null; }
    if (chartRendimiento)  { chartRendimiento.destroy();  chartRendimiento = null; }

    // ========== 1. EVOLUCIÓN DIARIA (una línea por mes) ==========
    const mesesUsar = mesesEvolucion.length > 0 ? mesesEvolucion : getSelectedMeses();
    const mesesFinal = mesesUsar.length > 0 ? mesesUsar : MESES_ORDEN;

    const diasSet = new Set(filteredData.map(d => d.dia));
    const dias = [...diasSet].sort((a, b) => a - b);
    const labelsEvol = dias.map(d => `Día ${d}`);

    const paletaEvol = ['#667eea','#f6ad55','#68d391','#fc8181','#9f7aea','#ed8936','#4299e1','#38b2ac','#ed64a6'];

    const datasetsEvol = mesesFinal.map((mes, i) => ({
        label: mes,
        data: dias.map(dia =>
            filteredData.filter(d => d.mes === mes && d.dia === dia)
                        .reduce((s, d) => s + num(d.total), 0)
        ),
        borderColor: paletaEvol[i % paletaEvol.length],
        backgroundColor: paletaEvol[i % paletaEvol.length] + '33',
        borderWidth: 2,
        fill: false,
        tension: 0.3,
        pointRadius: 2,
        pointHoverRadius: 5
    }));

    chartEvolucion = new Chart(document.getElementById('chartEvolucion'), {
        type: 'line',
        data: { labels: labelsEvol, datasets: datasetsEvol },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: 'index', intersect: false },
            plugins: {
                legend: { display: true, position: 'top' },
                tooltip: {
                    callbacks: {
                        title: items => items[0].label,
                        label: ctx => `${ctx.dataset.label}: ${ctx.parsed.y}`
                    }
                }
            },
            scales: {
                x: {
                    ticks: { autoSkip: true, maxTicksLimit: 15, maxRotation: 45 },
                    title: { display: true, text: 'Día del mes' }
                },
                y: {
                    beginAtZero: true,
                    ticks: { precision: 0 },
                    title: { display: true, text: 'Atenciones' }
                }
            }
        }
    });

    // ========== 2. GRAVEDAD ==========
    const leve = sumField(filteredData, 'leve');
    const mod  = sumField(filteredData, 'mod');
    const sev  = sumField(filteredData, 'sev');

    let sevFinal = sev;
    if (sev === 0) {
        const alt = sumField(filteredData, 'grave') || sumField(filteredData, 'severidad') || sumField(filteredData, 'critico');
        if (alt > 0) sevFinal = alt;
    }

    let gravedadConfig;
    if (categoriaGravedad === 'all') {
        gravedadConfig = {
            labels: ['🟢 Leve', '🟡 Moderado', '🔴 Severo'],
            data: [leve, mod, sevFinal],
            colors: ['#48bb78', '#ed8936', '#fc8181']
        };
    } else if (categoriaGravedad === 'leve') {
        gravedadConfig = { labels: ['🟢 Leve'], data: [leve], colors: ['#48bb78'] };
    } else if (categoriaGravedad === 'mod') {
        gravedadConfig = { labels: ['🟡 Moderado'], data: [mod], colors: ['#ed8936'] };
    } else {
        gravedadConfig = { labels: ['🔴 Severo'], data: [sevFinal], colors: ['#fc8181'] };
    }

    chartGravedad = new Chart(document.getElementById('chartGravedad'), {
        type: 'bar',
        data: {
            labels: gravedadConfig.labels,
            datasets: [{
                label: 'Pacientes',
                data: gravedadConfig.data,
                backgroundColor: gravedadConfig.colors,
                borderRadius: 8,
                barPercentage: 0.55
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            indexAxis: 'y',
            plugins: {
                legend: { display: false },
                tooltip: { callbacks: { label: ctx => `${ctx.label}: ${ctx.parsed.x}` } }
            },
            scales: { x: { beginAtZero: true, ticks: { precision: 0 } } }
        }
    });

    // ========== 3. VENTILATORIO POR MES (% de días-cama) ==========
    const mesesVent = getSelectedMeses().length > 0 ? getSelectedMeses() : MESES_ORDEN;

    const pctPorMes = (campo) => mesesVent.map(m => {
        const dataMes = filteredData.filter(d => d.mes === m);
        const totalDias = dataMes.reduce((s,d) => s + num(d.total), 0);
        const sumaCampo = dataMes.reduce((s,d) => s + num(d[campo]), 0);
        return totalDias > 0 ? Math.round((sumaCampo / totalDias) * 100) : 0;
    });

    const o2PorMes   = pctPorMes('o2');
    const cnafPorMes = pctPorMes('cnaf');
    const tqtPorMes  = pctPorMes('tqt');
    const vmPorMes   = pctPorMes('vm');

    chartVentilatorio = new Chart(document.getElementById('chartVentilatorio'), {
        type: 'bar',
        data: {
            labels: mesesVent,
            datasets: [
                { label: 'O2',   data: o2PorMes,   backgroundColor: '#3498DB', borderRadius: 6 },
                { label: 'CNAF', data: cnafPorMes, backgroundColor: '#1ABC9C', borderRadius: 6 },
                { label: 'TQT',  data: tqtPorMes,  backgroundColor: '#E74C3C', borderRadius: 6 },
                { label: 'VM',   data: vmPorMes,   backgroundColor: '#9b59b6', borderRadius: 6 }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { position: 'top' },
                tooltip: { callbacks: { label: ctx => `${ctx.dataset.label}: ${ctx.parsed.y}%` } }
            },
            scales: { y: { beginAtZero: true, ticks: { callback: v => v + '%' } } }
        }
    });

    // ========== 4. DIAGNÓSTICOS POR MES (% del total de diagnósticos del mes) ==========
    const mesesActivos = getSelectedMeses().length > 0 ? getSelectedMeses() : MESES_ORDEN;
    const gruposActivos = Object.keys(AGRUPACION_DIAG);
    const valoresPorMes = {};
    const totalesPorMes = {};

    mesesActivos.forEach(m => {
        valoresPorMes[m] = {};
        gruposActivos.forEach(g => valoresPorMes[m][g] = 0);

        if (typeof diagnosticosPorMes !== 'undefined' && diagnosticosPorMes[m]) {
            Object.keys(diagnosticosPorMes[m]).forEach(nombreOriginal => {
                const grupo = agruparDiagnostico(nombreOriginal);
                if (grupo) {
                    valoresPorMes[m][grupo] += diagnosticosPorMes[m][nombreOriginal];
                }
            });
        }

        totalesPorMes[m] = Object.values(valoresPorMes[m]).reduce((a,b) => a+b, 0);
    });

    const paletaDiag = ['#667eea','#ed8936','#68d391','#fc8181','#9f7aea'];

    const datasetsDiag = gruposActivos.map((grupo, i) => ({
        label: grupo,
        data: mesesActivos.map(m => {
            const total = totalesPorMes[m];
            return total > 0 ? Math.round((valoresPorMes[m][grupo] / total) * 100) : 0;
        }),
        backgroundColor: paletaDiag[i % paletaDiag.length],
        borderRadius: 4
    }));

    chartDiagnosticos = new Chart(document.getElementById('chartDiagnosticos'), {
        type: 'bar',
        data: { labels: mesesActivos, datasets: datasetsDiag },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { position: 'top' },
                tooltip: { callbacks: { label: ctx => `${ctx.dataset.label}: ${ctx.parsed.y}%` } }
            },
            scales: {
                x: { stacked: true },
                y: {
                    stacked: true,
                    beginAtZero: true,
                    max: 100,
                    ticks: { callback: v => v + '%' }
                }
            }
        }
    });

    // ========== 5. RENDIMIENTO POR MÓDULO ==========
    const selectedModulos = getSelectedModulos();
    const labelsRend = getSelectedMeses().length > 0 ? getSelectedMeses() : MESES_ORDEN;

    if (selectedModulos.length === 0) {
        chartRendimiento = new Chart(document.getElementById('chartRendimiento'), {
            type: 'bar',
            data: { labels: ['Sin módulos'], datasets: [] },
            options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }
        });
    } else if (selectedModulos.length === 1) {
        const modulo = selectedModulos[0];
        const datosModulo = filteredData.filter(d => d.modulo === modulo);
        const promediosMensuales = labelsRend.map(mes => {
            const dataMes = datosModulo.filter(d => d.mes === mes);
            return dataMes.length > 0 ? Math.round(dataMes.reduce((s,d) => s + num(d.rendimiento), 0) / dataMes.length) : 0;
        });
        const promedioTotal = datosModulo.length > 0 ?
            Math.round(datosModulo.reduce((s,d) => s + num(d.rendimiento), 0) / datosModulo.length) : 0;

        chartRendimiento = new Chart(document.getElementById('chartRendimiento'), {
            type: 'bar',
            data: {
                labels: labelsRend,
                datasets: [
                    {
                        label: 'Rendimiento mensual (%)',
                        data: promediosMensuales,
                        backgroundColor: '#667eea',
                        borderRadius: 8,
                        barPercentage: 0.6
                    },
                    {
                        label: 'Promedio total: ' + promedioTotal + '%',
                        data: labelsRend.map(() => promedioTotal),
                        type: 'line',
                        borderColor: '#2d3748',
                        borderWidth: 3,
                        borderDash: [8,4],
                        pointRadius: 5,
                        pointBackgroundColor: '#2d3748',
                        fill: false
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { position: 'top' } },
                scales: { y: { beginAtZero: true, max: 100, ticks: { callback: v => v + '%' } } }
            }
        });
    } else {
        const datasets = [];
        const colores = ['#667eea','#f6ad55','#68d391','#fc8181','#9f7aea','#ed8936'];
        selectedModulos.forEach((modulo, index) => {
            const dataPorMes = labelsRend.map(mes => {
                const dataMes = filteredData.filter(d => d.modulo === modulo && d.mes === mes);
                return dataMes.length > 0 ? Math.round(dataMes.reduce((s,d) => s + num(d.rendimiento), 0) / dataMes.length) : 0;
            });
            datasets.push({
                label: modulo,
                data: dataPorMes,
                backgroundColor: colores[index % colores.length],
                borderRadius: 4,
                barPercentage: 0.7
            });
        });

        chartRendimiento = new Chart(document.getElementById('chartRendimiento'), {
            type: 'bar',
            data: { labels: labelsRend, datasets: datasets },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { position: 'top' } },
                scales: { y: { beginAtZero: true, max: 100, ticks: { callback: v => v + '%' } } }
            }
        });
    }
}

// ================= TABLA PRINCIPAL =================
function updateTable() {
    const tbody = document.getElementById('tableBody');
    tbody.innerHTML = '';

    if (filteredData.length === 0) {
        tbody.innerHTML = '<tr><td colspan="15" style="text-align:center;padding:30px;color:#a0aec0;">📭 No hay datos</td></tr>';
        return;
    }

    const sorted = [...filteredData].sort((a, b) => {
        if (a.mes !== b.mes) return MESES_ORDEN.indexOf(a.mes) - MESES_ORDEN.indexOf(b.mes);
        return a.dia - b.dia;
    });

    const maxFilas = 500;
    const mostrar = sorted.slice(0, maxFilas);

    mostrar.forEach(d => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td><strong>${d.dia}</strong></td>
            <td><span class="badge badge-${String(d.mes).toLowerCase()}">${d.mes}</span></td>
            <td>${d.modulo}</td>
            <td><strong>${num(d.total)}</strong></td>
            <td>${num(d.ingreso)}</td>
            <td>${num(d.leve)}</td>
            <td>${num(d.mod)}</td>
            <td>${num(d.sev)}</td>
            <td>${num(d.o2)}</td>
            <td>${num(d.cnaf)}</td>
            <td>${num(d.tqt)}</td>
            <td>${num(d.plt)}</td>
            <td>${num(d.drenajes)}</td>
            <td>${num(d.vm)}</td>
            <td style="color:${num(d.rendimiento) >= 80 ? '#48bb78' : num(d.rendimiento) >= 60 ? '#ed8936' : '#fc8181'};font-weight:600;">${num(d.rendimiento)}%</td>
        `;
        tbody.appendChild(tr);
    });

    if (sorted.length > maxFilas) {
        const tr = document.createElement('tr');
        tr.innerHTML = `<td colspan="15" style="text-align:center;padding:12px;color:#718096;font-style:italic;">... mostrando las primeras ${maxFilas} filas de ${sorted.length} totales</td>`;
        tbody.appendChild(tr);
    }
}

// ================= TABLA DIAGNÓSTICOS =================
function updateDiagnosticos() {
    const tbody = document.getElementById('diagnosticosBody');
    tbody.innerHTML = '';

    if (typeof diagnosticosPorMes === 'undefined') {
        tbody.innerHTML = '<tr><td colspan="11" style="text-align:center;padding:20px;">Sin datos de diagnósticos.</td></tr>';
        return;
    }

    const mesesActivos = getSelectedMeses().length > 0 ? getSelectedMeses() : MESES_ORDEN;
    const gruposActivos = Object.keys(AGRUPACION_DIAG);

    const valores = {};
    const totalesMes = {};

    gruposActivos.forEach(g => valores[g] = {});
    MESES_ORDEN.forEach(m => {
        totalesMes[m] = 0;
        gruposActivos.forEach(g => valores[g][m] = 0);
    });

    mesesActivos.forEach(m => {
        if (!diagnosticosPorMes[m]) return;
        Object.keys(diagnosticosPorMes[m]).forEach(nombreOriginal => {
            const grupo = agruparDiagnostico(nombreOriginal);
            if (grupo) {
                valores[grupo][m] += diagnosticosPorMes[m][nombreOriginal];
                totalesMes[m] += diagnosticosPorMes[m][nombreOriginal];
            }
        });
    });

    const filas = gruposActivos.map(grupo => {
        const celdas = mesesActivos.map(m => {
            const v = valores[grupo][m];
            const tot = totalesMes[m];
            if (tot === 0) return { n: 0, pct: 0 };
            return { n: v, pct: Math.round((v / tot) * 100) };
        });
        const totalNum = celdas.reduce((a,c) => a + c.n, 0);
        return { grupo, celdas, totalNum };
    });

    filas.sort((a,b) => b.totalNum - a.totalNum);

    filas.forEach(f => {
        const tr = document.createElement('tr');
        const celdasHtml = f.celdas.map(c =>
            `<td style="text-align:center;">${c.n > 0 ? c.n + ' <span style="color:#718096;font-size:0.85em;">(' + c.pct + '%)</span>' : '—'}</td>`
        ).join('');
        tr.innerHTML = `
            <td><strong>${f.grupo}</strong></td>
            ${celdasHtml}
            <td style="text-align:center;font-weight:700;background:#f7fafc;">${f.totalNum}</td>
        `;
        tbody.appendChild(tr);
    });
}

// ================= RESET =================
function resetFilters() {
    document.querySelectorAll('.modulo-checkbox').forEach(cb => cb.checked = true);
    document.querySelectorAll('.mes-checkbox').forEach(cb => cb.checked = true);
    document.getElementById('diaFilter').value = '31';
    document.getElementById('diaValue').textContent = '31';

    // Volver a "Todas" en el toggle de gravedad
    categoriaGravedad = 'all';
    const gravedadToggle = document.getElementById('gravedadToggle');
    if (gravedadToggle) {
        gravedadToggle.querySelectorAll('.gravedad-btn').forEach(b => b.classList.remove('active'));
        const allBtn = gravedadToggle.querySelector('.gravedad-btn[data-cat="all"]');
        if (allBtn) allBtn.classList.add('active');
    }

    // Limpiar selector de meses del gráfico de evolución
    mesesEvolucion = [];
    const contEv = document.getElementById('evolucionMeses');
    if (contEv) {
        contEv.querySelectorAll('.mes-ev-checkbox').forEach(cb => cb.checked = false);
    }

    updateDashboard();
}
