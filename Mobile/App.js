import React, { useState, useRef } from 'react';
import { 
  View, Text, TextInput, TouchableOpacity, ScrollView, 
  Alert, StyleSheet, KeyboardAvoidingView, Platform, SafeAreaView, Keyboard
} from 'react-native';

import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

export default function App() {
  const scrollViewRef = useRef(null);
  const inputPosicoes = useRef({});

  // --- LÓGICA DE TEMA (Iniciando sempre como TRUE / Escuro) ---
  const [isDarkMode, setIsDarkMode] = useState(true);

  const toggleTheme = () => setIsDarkMode(!isDarkMode);

  const theme = {
    background: isDarkMode ? '#121212' : '#F0F2F5',
    card: isDarkMode ? '#1E1E1E' : '#FFFFFF',
    text: isDarkMode ? '#FFFFFF' : '#2c3e50',
    inputText: isDarkMode ? '#E0E0E0' : '#333',
    inputBorder: isDarkMode ? '#333' : '#eee',
    label: isDarkMode ? '#bbb' : '#95a5a6',
    placeholder: isDarkMode ? '#666' : '#ccc',
  };

  // --- ESTADOS DO SISTEMA ---
  const [etapa, setEtapa] = useState(1);
  const [dados, setDados] = useState({
    cliente: '', imovel: '', valorTotal: '', entrada: '',
    capMeses: '', capJuros: '', mValorBase: '', mQtd: '', mJuros: '',
    aValorBase: '', aQtd: '', aJuros: ''
  });

  const [calculos, setCalculos] = useState({
    saldoDevedor: 0,
    saldoInicial: 0,
    valorFuturo: 0,
    parcelaMensal: 0,
    parcelaAnual: 0,
    calcularComAnuais: false,
    valorAnual30: 0
  });

  // --- UTILITÁRIOS ---
  const formatarMoeda = (valor) => {
    if (valor === null || valor === undefined || isNaN(valor)) return 'R$ 0,00';
    return 'R$ ' + valor.toFixed(2).replace('.', ',').replace(/(\d)(?=(\d{3})+(?!\d))/g, '$1.');
  };

  const converterParaFloat = (texto) => {
    if (!texto) return 0;
    const limpo = texto.toString().replace(/\D/g, '');
    return (parseFloat(limpo) / 100) || 0;
  };

  const formatarCentavosInput = (valorFloat) => {
    return Math.round((valorFloat || 0) * 100).toString();
  };

  const handleMoedaInput = (valorRaw, campo) => {
    const apenasNumeros = valorRaw.replace(/\D/g, '');
    setDados(prev => ({ ...prev, [campo]: apenasNumeros }));
  };

  const registrarPosicaoInput = (nome, event) => {
    inputPosicoes.current[nome] = event.nativeEvent.layout.y;
  };

  const rolarParaInput = (nome) => {
    const y = inputPosicoes.current[nome];
    if (typeof y === 'number' && scrollViewRef.current) {
      setTimeout(() => {
        scrollViewRef.current?.scrollTo({ y: Math.max(0, y - 100), animated: true });
      }, 120);
    }
  };

  const voltarEtapa = () => {
    Keyboard.dismiss();
    if (etapa === 2) {
      // 2 → 1: restaura saldo base (após anuais, antes de capitalizar)
      setDados(prev => ({ ...prev, capMeses: '', capJuros: '' }));
      setCalculos(prev => ({
        ...prev,
        valorFuturo: 0,
        saldoDevedor: prev.saldoInicial - (prev.calcularComAnuais ? prev.valorAnual30 : 0)
      }));
      setEtapa(1);
    }
    else if (etapa === 3) {
      // 3 → 2: restaura saldo APÓS ANUAIS (antes de capitalizar), limpa capitalização
      setDados(prev => ({ ...prev, mValorBase: '', mQtd: '', mJuros: '' }));
      setCalculos(prev => ({
        ...prev,
        parcelaMensal: 0,
        valorFuturo: 0,
        saldoDevedor: prev.saldoInicial - (prev.calcularComAnuais ? prev.valorAnual30 : 0)
      }));
      setEtapa(2);
    }
    else if (etapa === 4) {
      // 4 → 3: restaura saldo CAPITALIZADO (valorFuturo), limpa anuais
      setDados(prev => ({ ...prev, aValorBase: '', aQtd: '', aJuros: '' }));
      setCalculos(prev => ({
        ...prev,
        parcelaAnual: 0,
        saldoDevedor: prev.valorFuturo > 0 ? prev.valorFuturo : prev.saldoInicial - (prev.calcularComAnuais ? prev.valorAnual30 : 0)
      }));
      setEtapa(3);
    }
    else if (etapa === 5) {
      // 5 → 4 ou 3: restaura igual ao 4→3
      const temAnuais = calculos.parcelaAnual > 0;
      setEtapa(temAnuais ? 4 : 3);
      if (temAnuais) {
        setCalculos(prev => ({
          ...prev,
          saldoDevedor: prev.valorFuturo > 0 ? prev.valorFuturo : prev.saldoInicial - (prev.calcularComAnuais ? prev.valorAnual30 : 0)
        }));
      }
    }
  };

  // --- FUNÇÕES DE CÁLCULO ---
  const prosseguirAposAnuais = (vaiCapitalizar, querAnuais, saldoAtual, totalVenda) => {
    const anual30 = querAnuais ? totalVenda * 0.30 : 0;
    const novoSaldo = querAnuais ? saldoAtual - anual30 : saldoAtual;

    setCalculos(prev => ({
      ...prev,
      saldoDevedor: novoSaldo,
      calcularComAnuais: querAnuais,
      valorAnual30: anual30
    }));

    if (vaiCapitalizar) {
      setEtapa(2);
    } else {
      setDados(prev => ({ ...prev, mValorBase: formatarCentavosInput(novoSaldo) }));
      setEtapa(3);
    }
  };

  const validarEtapa1 = () => {
    Keyboard.dismiss();
    const total = converterParaFloat(dados.valorTotal);
    if (total <= 0) return Alert.alert("Erro", "Informe o Valor Total.");
    const saldo = total - converterParaFloat(dados.entrada);
    setCalculos(prev => ({
      ...prev,
      saldoDevedor: saldo,
      saldoInicial: saldo,
      valorFuturo: 0,
      parcelaMensal: 0,
      parcelaAnual: 0,
      calcularComAnuais: false,
      valorAnual30: 0
    }));

    const perguntarAnuais = (vaiCapitalizar) => {
      Alert.alert("Anuais", "Deseja calcular com anuais?", [
        { text: "NÃO", onPress: () => prosseguirAposAnuais(vaiCapitalizar, false, saldo, total) },
        { text: "SIM", onPress: () => prosseguirAposAnuais(vaiCapitalizar, true, saldo, total) }
      ]);
    };
    
    Alert.alert("Confirmação", "Deseja capitalizar o saldo?", [
      { text: "NÃO", onPress: () => perguntarAnuais(false) },
      { text: "SIM", onPress: () => perguntarAnuais(true) }
    ]);
  };

  const calcularCapitalizacao = () => {
    Keyboard.dismiss();
    const n = parseInt(dados.capMeses) || 0;
    const i = parseFloat(dados.capJuros.replace(',', '.')) / 100 || 0;
    if (n <= 0) return Alert.alert("Erro", "Informe Meses (superior a 0).");
    if (i <= 0) return Alert.alert("Erro", "Informe Taxa de Juros % (superior a 0).");
    const vf = calculos.saldoDevedor * Math.pow((1 + i), n);
    setCalculos(prev => ({ ...prev, valorFuturo: vf, saldoDevedor: vf }));
    setDados(prev => ({ ...prev, mValorBase: formatarCentavosInput(vf) }));
    setEtapa(3);
  };

  const calcularMensal = () => {
    Keyboard.dismiss();
    const pBase = converterParaFloat(dados.mValorBase);
    const n = parseInt(dados.mQtd) || 0;
    const i = parseFloat(dados.mJuros.replace(',', '.')) / 100 || 0;

    if (pBase <= 0) return Alert.alert("Erro", "Informe Valor Base Mensal (superior a 0).");
    if (n <= 0) return Alert.alert("Erro", "Informe Quantidade de Meses (superior a 0).");
    if (i <= 0) return Alert.alert("Erro", "Informe Taxa Juros % (superior a 0).");
    if (pBase > (calculos.saldoDevedor + 0.01)) {
      return Alert.alert("Valor Inválido", "O Valor Base Mensal não pode ser maior que o Saldo Devedor.");
    }

    let parcela = n > 0 ? (i > 0 ? pBase * (i * Math.pow(1 + i, n)) / (Math.pow(1 + i, n) - 1) : pBase / n) : 0;
    setCalculos(prev => ({
      ...prev,
      parcelaMensal: parcela,
      parcelaAnual: 0,
    }));

    const falta = calculos.saldoDevedor - pBase;
    if (calculos.calcularComAnuais) {
      setDados(prev => ({ ...prev, aValorBase: formatarCentavosInput(calculos.valorAnual30) }));
      setEtapa(4);
    } else if (falta <= 0.001) {
      setEtapa(5);
    } else {
      setDados(prev => ({ ...prev, aValorBase: formatarCentavosInput(falta) }));
      setEtapa(4);
    }
  };

  const calcularAnual = () => {
    Keyboard.dismiss();
    const pBaseA = converterParaFloat(dados.aValorBase);
    const n = parseInt(dados.aQtd) || 0;
    const i = parseFloat(dados.aJuros.replace(',', '.')) / 100 || 0;

    if (pBaseA <= 0) return Alert.alert("Erro", "Informe Valor Base Anual (superior a 0).");
    if (n <= 0) return Alert.alert("Erro", "Informe Quantidade de Anuais (superior a 0).");
    if (i <= 0) return Alert.alert("Erro", "Informe Taxa Juros % (superior a 0).");

    const saldoRestante = calculos.saldoDevedor - converterParaFloat(dados.mValorBase);
    if (!calculos.calcularComAnuais && pBaseA > (saldoRestante + 0.05)) {
      return Alert.alert("Valor Inválido", "O Valor Base Anual excede o saldo restante.");
    }

    let parcela = n > 0 ? (i > 0 ? pBaseA * (i * Math.pow(1 + i, n)) / (Math.pow(1 + i, n) - 1) : pBaseA / n) : 0;
    setCalculos(prev => ({
      ...prev,
      parcelaAnual: parcela,
    }));
    setEtapa(5);
  };

  const gerarPDF = async () => {
    Keyboard.dismiss();
    const html = `
      <html>
        <head>
          <style>
            body { font-family: 'Helvetica'; padding: 20px; color: #2c3e50; }
            h1 { text-align: center; color: #2c3e50; }
            .card { border: 1px solid #eee; padding: 15px; border-radius: 10px; margin-bottom: 10px; }
            .row { display: flex; justify-content: space-between; margin-bottom: 5px; border-bottom: 1px solid #f9f9f9; padding-bottom: 5px; }
            .label { font-weight: bold; }
          </style>
        </head>
        <body>
          <h1>Simulação Saldo Zero</h1>
          <div class="card">
            <div class="row"><span class="label">Cliente:</span> <span>${dados.cliente || '---'}</span></div>
            <div class="row"><span class="label">Imóvel:</span> <span>${dados.imovel || '---'}</span></div>
          </div>
          <div class="card">
            <div class="row"><span>Valor do Imóvel:</span> <span>${formatarMoeda(converterParaFloat(dados.valorTotal))}</span></div>
            <div class="row"><span>Entrada:</span> <span>${formatarMoeda(converterParaFloat(dados.entrada))}</span></div>
            ${calculos.calcularComAnuais ? `
              <div class="row"><span>Reserva Anual (30%):</span> <span>${formatarMoeda(calculos.valorAnual30)}</span></div>
            ` : ''}
            ${calculos.valorFuturo > 0 ? `
              <div class="row"><span>Saldo Capitalizado:</span> <span>${formatarMoeda(calculos.valorFuturo)}</span></div>
              <div class="row"><span>Taxa Cap. (${dados.capMeses} meses):</span> <span>${dados.capJuros}%</span></div>
            ` : ''}
          </div>
          <div class="card">
            <div class="row"><span class="label">Mensalidades (${dados.mQtd}x):</span> <span>${formatarMoeda(calculos.parcelaMensal)}</span></div>
            <div class="row"><span class="label">Juros Mensal:</span> <span>${dados.mJuros}%</span></div>
            ${calculos.parcelaAnual > 0 ? `
              <div class="row" style="margin-top:10px;"><span class="label">Anuais (${dados.aQtd}x):</span> <span>${formatarMoeda(calculos.parcelaAnual)}</span></div>
              <div class="row"><span class="label">Juros Anual:</span> <span>${dados.aJuros}%</span></div>
            ` : ''}
          </div>
        </body>
      </html>
    `;
    try {
      const { uri } = await Print.printToFileAsync({ html });
      await Sharing.shareAsync(uri);
    } catch (e) { Alert.alert("Erro", "Falha ao gerar PDF"); }
  };

  const resetGeral = () => {
    Keyboard.dismiss();
    setEtapa(1);
    setDados({ cliente: '', imovel: '', valorTotal: '', entrada: '', capMeses: '', capJuros: '', mValorBase: '', mQtd: '', mJuros: '', aValorBase: '', aQtd: '', aJuros: '' });
    setCalculos({ saldoDevedor: 0, saldoInicial: 0, valorFuturo: 0, parcelaMensal: 0, parcelaAnual: 0, calcularComAnuais: false, valorAnual30: 0 });
    scrollViewRef.current?.scrollTo({ y: 0, animated: true });
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <KeyboardAvoidingView
        behavior="padding"
        keyboardVerticalOffset={Platform.OS === "ios" ? 20 : 0}
        style={styles.flexFull}
      >
        <ScrollView
          ref={scrollViewRef}
          style={styles.flexFull}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          scrollEnabled={true}
          showsVerticalScrollIndicator={true}
        >
          <Text style={[styles.header, { color: theme.text }]}>Simulador Saldo Zero</Text>

          <Card title="1. Dados Iniciais" theme={theme}>
            <CustomInput label="CLIENTE (OPCIONAL)" theme={theme} value={dados.cliente} onChangeText={t => setDados({...dados, cliente: t})} onLayout={e => registrarPosicaoInput('cliente', e)} onFocus={() => rolarParaInput('cliente')} />
            <CustomInput label="IMÓVEL (OPCIONAL)" theme={theme} value={dados.imovel} onChangeText={t => setDados({...dados, imovel: t})} onLayout={e => registrarPosicaoInput('imovel', e)} onFocus={() => rolarParaInput('imovel')} />
            <CustomInput label="VALOR TOTAL *" theme={theme} keyboardType="numeric" value={formatarMoeda(converterParaFloat(dados.valorTotal))} onChangeText={t => handleMoedaInput(t, 'valorTotal')} onLayout={e => registrarPosicaoInput('valorTotal', e)} onFocus={() => rolarParaInput('valorTotal')} />
            <CustomInput label="ENTRADA" theme={theme} keyboardType="numeric" value={formatarMoeda(converterParaFloat(dados.entrada))} onChangeText={t => handleMoedaInput(t, 'entrada')} onLayout={e => registrarPosicaoInput('entrada', e)} onFocus={() => rolarParaInput('entrada')} />
            {etapa === 1 && <Btn onPress={validarEtapa1} color="#2c3e50" title="PRÓXIMO" />}
            {calculos.saldoInicial > 0 && <Text style={[styles.res, {color: theme.text}]}>Saldo Inicial: {formatarMoeda(calculos.saldoInicial)}</Text>}
            {calculos.calcularComAnuais && <Text style={[styles.res, {color: '#e67e22'}]}>Saldo Após Anuais (30%): {formatarMoeda(calculos.saldoDevedor)}</Text>}
          </Card>

          {etapa === 2 && (
            <Card title="2. Capitalização" color="#8e44ad" theme={theme}>
              <CustomInput label="MESES *" theme={theme} keyboardType="numeric" value={dados.capMeses} onChangeText={t => setDados({...dados, capMeses: t})} onLayout={e => registrarPosicaoInput('capMeses', e)} onFocus={() => rolarParaInput('capMeses')} />
              <CustomInput label="TAXA JUROS % *" theme={theme} keyboardType="numeric" value={dados.capJuros} onChangeText={t => setDados({...dados, capJuros: t})} onLayout={e => registrarPosicaoInput('capJuros', e)} onFocus={() => rolarParaInput('capJuros')} />
              <View style={styles.rowButtons}>
                <Btn onPress={voltarEtapa} color="#95a5a6" title="VOLTAR" half />
                <Btn onPress={calcularCapitalizacao} color="#8e44ad" title="CALCULAR" half />
              </View>
            </Card>
          )}

          {etapa >= 3 && etapa !== 2 && (
            <Card title="3. Mensalidades" color="#3498db" theme={theme}>
              {calculos.valorFuturo > 0 && (
                <View style={[styles.infoCapBox, {backgroundColor: isDarkMode ? '#2d1b33' : '#f3e5f5'}]}><Text style={styles.infoCapText}>Saldo Capitalizado: {formatarMoeda(calculos.valorFuturo)}</Text></View>
              )}
              <CustomInput label="VALOR BASE MENSAL *" theme={theme} keyboardType="numeric" value={formatarMoeda(converterParaFloat(dados.mValorBase))} onChangeText={t => handleMoedaInput(t, 'mValorBase')} onLayout={e => registrarPosicaoInput('mValorBase', e)} onFocus={() => rolarParaInput('mValorBase')} />
              <CustomInput label="QUANTIDADE MESES *" theme={theme} keyboardType="numeric" value={dados.mQtd} onChangeText={t => setDados({...dados, mQtd: t})} onLayout={e => registrarPosicaoInput('mQtd', e)} onFocus={() => rolarParaInput('mQtd')} />
              <CustomInput label="TAXA JUROS % *" theme={theme} keyboardType="numeric" value={dados.mJuros} onChangeText={t => setDados({...dados, mJuros: t})} onLayout={e => registrarPosicaoInput('mJuros', e)} onFocus={() => rolarParaInput('mJuros')} />
              {etapa === 3 && (
                <View style={styles.rowButtons}>
                  <Btn onPress={voltarEtapa} color="#95a5a6" title="VOLTAR" half />
                  <Btn onPress={calcularMensal} color="#3498db" title="CALCULAR" half />
                </View>
              )}
              {calculos.parcelaMensal > 0 && <Text style={styles.resBlue}>Parcela: {formatarMoeda(calculos.parcelaMensal)}</Text>}
            </Card>
          )}

          {(etapa === 4 || (etapa === 5 && calculos.parcelaAnual > 0)) ? (
            <Card title="4. Anuais" color="#e74c3c" theme={theme}>
              <CustomInput label="VALOR BASE ANUAL *" theme={theme} keyboardType="numeric" value={formatarMoeda(converterParaFloat(dados.aValorBase))} onChangeText={t => handleMoedaInput(t, 'aValorBase')} onLayout={e => registrarPosicaoInput('aValorBase', e)} onFocus={() => rolarParaInput('aValorBase')} />
              <CustomInput label="QTD ANUAIS *" theme={theme} keyboardType="numeric" value={dados.aQtd} onChangeText={t => setDados({...dados, aQtd: t})} onLayout={e => registrarPosicaoInput('aQtd', e)} onFocus={() => rolarParaInput('aQtd')} />
              <CustomInput label="JUROS % *" theme={theme} keyboardType="numeric" value={dados.aJuros} onChangeText={t => setDados({...dados, aJuros: t})} onLayout={e => registrarPosicaoInput('aJuros', e)} onFocus={() => rolarParaInput('aJuros')} />
              {etapa === 4 && (
                <View style={styles.rowButtons}>
                  <Btn onPress={voltarEtapa} color="#95a5a6" title="VOLTAR" half />
                  <Btn onPress={calcularAnual} color="#e74c3c" title="CALCULAR" half />
                </View>
              )}
              {calculos.parcelaAnual > 0 && <Text style={styles.resRed}>Parcela Anual: {formatarMoeda(calculos.parcelaAnual)}</Text>}
            </Card>
          ) : null}

          {etapa === 5 && (
            <View style={styles.footer}>
              <Text style={styles.ok}>Simulação Finalizada!</Text>
              <View style={styles.rowExport}>
                <Btn onPress={gerarPDF} color="#27ae60" title="GERAR PDF" half />
                <Btn 
                  onPress={toggleTheme} 
                  color={isDarkMode ? "#f1c40f" : "#2c3e50"} 
                  title={isDarkMode ? "MODO CLARO" : "MODO ESCURO"} 
                  half 
                />
              </View>
              <View style={styles.rowButtons}>
                <Btn onPress={voltarEtapa} color="#95a5a6" title="CORRIGIR" half />
                <Btn onPress={resetGeral} color="#e67e22" title="NOVA SIMULAÇÃO" half />
              </View>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

// --- COMPONENTES AUXILIARES ---
const Card = ({ children, title, color = "#2c3e50", theme }) => (
  <View style={[styles.card, { backgroundColor: theme.card, borderTopColor: color }]}>
    <Text style={[styles.cardTitle, { color }]}>{title}</Text>
    {children}
  </View>
);

const CustomInput = ({ label, theme, onLayout, ...props }) => (
  <View style={styles.inputGap} onLayout={onLayout}>
    <Text style={[styles.label, { color: theme.label }]}>{label}</Text>
    <TextInput 
      {...props} 
      style={[styles.input, { color: theme.inputText, borderBottomColor: theme.inputBorder }]} 
      placeholderTextColor={theme.placeholder} 
    />
  </View>
);

const Btn = ({ title, onPress, color, half }) => (
  <TouchableOpacity activeOpacity={0.7} onPress={onPress} style={[styles.btn, { backgroundColor: color, flex: half ? 1 : undefined, marginHorizontal: half ? 5 : 0 }]}>
    <Text style={styles.btnText}>{title}</Text>
  </TouchableOpacity>
);

const styles = StyleSheet.create({
  container: { flex: 1 },
  flexFull: { flex: 1 },
  scrollContent: { flexGrow: 1, padding: 20, paddingBottom: 180 },
  header: { fontSize: 22, fontWeight: 'bold', textAlign: 'center', marginBottom: 20 },
  card: { padding: 15, borderRadius: 10, marginBottom: 15, borderTopWidth: 4, elevation: 4 },
  cardTitle: { fontWeight: 'bold', marginBottom: 10, fontSize: 13, textTransform: 'uppercase' },
  label: { fontSize: 10, fontWeight: 'bold', marginBottom: 2 },
  input: { borderBottomWidth: 1, paddingVertical: 8, marginBottom: 10, fontSize: 16 },
  inputGap: { marginBottom: 5 },
  btn: { padding: 15, borderRadius: 8, alignItems: 'center', marginTop: 10 },
  btnText: { color: 'white', fontWeight: 'bold', fontSize: 12 },
  rowButtons: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 5 },
  rowExport: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5, width: '100%' },
  footer: { marginTop: 20, alignItems: 'center', paddingBottom: 50 },
  ok: { color: '#27ae60', fontWeight: 'bold', fontSize: 18, marginBottom: 10 },
  res: { textAlign: 'center', fontWeight: 'bold', marginTop: 10 },
  resBlue: { textAlign: 'center', color: '#2980b9', fontWeight: 'bold', marginTop: 10, fontSize: 16 },
  resRed: { textAlign: 'center', color: '#c0392b', fontWeight: 'bold', marginTop: 10, fontSize: 16 },
  infoCapBox: { padding: 10, borderRadius: 6, marginBottom: 15, borderLeftWidth: 3, borderLeftColor: '#8e44ad' },
  infoCapText: { color: '#8e44ad', fontWeight: 'bold', fontSize: 12 }
});