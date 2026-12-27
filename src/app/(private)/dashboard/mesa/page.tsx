'use client';
import { TableInvoiceHistory } from '@/components/dashboard/mesas/TableInvoiceHistory';
import {useAccess} from '@/contexts/AccessContext';

import { useState, useEffect, useContext } from 'react';
import { toast } from 'react-toastify';
import { setupAPIClient } from '@/services/api';
import { AuthContext } from '@/contexts/AuthContext';
import { Button } from "@/components/ui/button";
import { TableAreaDialog } from '@/components/dashboard/mesas/TableAreaDialog';
import { Plus } from 'lucide-react';
import { DashboardPageHeader } from '@/components/dashboard/DashboardPageHeader';

// Components
import MesaStatusTabs from '@/components/dashboard/mesas/MesaStatusTabs';
import ModalPagamento from '@/components/dashboard/mesas/ModalPagamento';
import { CashierPOS } from '@/components/dashboard/caixa/CashierPOS';

// Types
import { Mesa } from '@/types/product';
import { parseCookies } from 'nookies';
import { usePosSettings } from '@/hooks/usePosSettings';
import { useReceiptPrinter } from '@/hooks/useReceiptPrinter';
import { CenterScreenLoader } from '@/components/ui/center-screen-loader';


export default function GerenciamentoMesasPage() {
  const [mesas, setMesas] = useState<Mesa[]>([]);
  const [activeTab, setActiveTab] = useState('todas');
  const [isLoading, setIsLoading] = useState(true);
  const { '@servFixe.token': token } = parseCookies();

  // Estado do modal de pagamento
  const [modalPagamento, setModalPagamento] = useState<{
    open: boolean;
    mesaId: string;
    mesaNumber: number;
  }>({ open: false, mesaId: '', mesaNumber: 0 });

  const [novaReserva, setNovaReserva] = useState({
    mesaId: '',
    clienteNome: '',
    clienteTelefone: '',
    clienteEmail: '',
    dataReserva: '',
    quantidadePessoas: 4
  });

  const {can}=useAccess();
  const { user } = useContext(AuthContext);
  const apiClient = setupAPIClient();
  const { settings: posSettings } = usePosSettings(user?.organizationId);
  const { printPaidReceipt } = useReceiptPrinter(posSettings);

  useEffect(() => {
    if (!user?.organizationId) return;
    fetchMesas();
    const refresh = () => { void fetchMesas(); };
    window.addEventListener('table-area-updated',refresh);
    return () => window.removeEventListener('table-area-updated',refresh);
  }, [user?.organizationId]);

  const fetchMesas = async () => {
    try {
      const response = await apiClient.get('/mesas', {
        params: {
          organizationId: user?.organizationId
        },
        headers: {
          Authorization: `Bearer ${token}`
        },
      });

      console.log("mesas", response)

      setMesas(response.data);
    } catch (error) {
      console.error('Erro ao buscar mesas:', error);
      toast.error('Erro ao carregar mesas');
    } finally {
      setIsLoading(false);
    }
  };

  const criarMesa = async (tableAreaId: string) => {
    try {
      const ultimoNumero =
        mesas.length > 0
          ? Math.max(...mesas.map(m => m.number))
          : 0;

      const novoNumero = ultimoNumero + 1;

      await apiClient.post(
        '/mesa',
        {
          numero: novoNumero,
          tableAreaId,
          organizationId: user?.organizationId
        },
        {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      );

      toast.success(`Mesa ${novoNumero} criada com sucesso!`);
      fetchMesas();
    } catch (error: any) {
      throw error;
    }
  };

  const gerarQRCode = async (mesaId: string, mesaNumber: number) => {
    try {
      const qrData = {
        url: `${window.location.origin}/menu/${user?.organizationId}/${mesaNumber}`,
        mesaId,
        mesaNumber
      };
      console.log("dados de Qr", qrData)
      const response = await apiClient.post('/mesas/gerar-qrcode', qrData);

      setMesas(prev => prev.map(mesa =>
        mesa.id === mesaId ? { ...mesa, qrCodeUrl: response.data.qrCodeUrl } : mesa
      ));

      toast.success('QR Code gerado com sucesso!');
    } catch (error) {
      console.error('Erro ao gerar QR Code:', error);
      toast.error('Erro ao gerar QR Code');
    }
  };

  const criarReserva = async (reservaData: any) => {
    if (!reservaData.mesaId || !reservaData.clienteNome || !reservaData.dataReserva) {
      toast.warning('Preencha todos os campos obrigatórios');
      return;
    }

    try {
      await apiClient.post('/reservas', {
        ...reservaData,
        organizationId: user?.organizationId
      });

      toast.success('Reserva criada com sucesso!');
      fetchMesas();
      setNovaReserva({
        mesaId: '',
        clienteNome: '',
        clienteTelefone: '',
        clienteEmail: '',
        dataReserva: '',
        quantidadePessoas: 4
      });
      setActiveTab('ocupadas');
    } catch (error) {
      console.error('Erro ao criar reserva:', error);
      toast.error('Erro ao criar reserva');
    }
  };

  // Abre o modal de pagamento em vez de fechar directamente
  const fecharMesa = (mesaId: string) => {
    const mesa = mesas.find(m => m.id === mesaId);
    if (!mesa) {
      toast.error('Mesa não encontrada');
      return;
    }
    setModalPagamento({ open: true, mesaId, mesaNumber: mesa.number });
  };

  // Callback após pagamento confirmado com sucesso
  const handlePagamentoSucesso = async (dadosFechamento: any) => {
    fetchMesas();
    // Gerar PDF do recibo já pago
    if (dadosFechamento) {
      const infoPagamento = {
        metodo: dadosFechamento.metodoPagamento,
        valorPago: dadosFechamento.valorPago,
        trocoPara: dadosFechamento.trocoPara
      };
      
      return await printPaidReceipt(dadosFechamento, infoPagamento, true);
    }
    return false;
  };


  const GetFact = async (mesaId: string) => {
    try {
      const mesa = mesas.find(m => m.id === mesaId);

      if (!mesa) {
        toast.error('Mesa não encontrada');
        return;
      }

      // Apenas consultar os dados do consumo - NÃO fecha a mesa
      const response = await apiClient.get(`/fact/${mesa.number}`, {
        params: {
          organizationId: user?.organizationId
        },
        headers: {
          Authorization: `Bearer ${token}`
        }
      });

      const dadosSessao = response.data;

      toast.info('A preparar a impressão da consulta...');

      // Gerar apenas o PDF de consulta - sem fechar mesa nem atualizar
      const { gerarPDFReciboNaoPago } = await import('@/components/dashboard/mesas/pdfNpago');
      await gerarPDFReciboNaoPago(posSettings.printLogo ? dadosSessao : {...dadosSessao, organization: {...dadosSessao.organization, imageLogo:null}}, posSettings.paperWidth === 'a4' ? false : posSettings.paperWidth, true);

    } catch (error: any) {
      console.error('Erro ao consultar consumo:', error);
      const msg = error?.response?.data?.error || 'Erro ao consultar consumo';
      toast.error(msg);
    }
  };
  const eliminarMesa = async (mesaId: string) => {
    try {
      await apiClient.delete(`/mesa/${mesaId}`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      toast.success('Mesa eliminada com sucesso');
      fetchMesas(); // refresh

    } catch (error: any) {
      const message =
        error?.response?.data?.message || 'Erro ao eliminar mesa';

      if (error.response?.status === 409) {
        toast.warning(message);
      } else {
        toast.error(message);
      }
    }
  };

  // Filtrar mesas
  const mesasLivres = mesas.filter(m => m.status === 'livre');
  const mesasOcupadas = mesas.filter(m => m.status === 'ocupada');
  const mesasReservadas = mesas.filter(m => m.status === 'reservada');

  if (isLoading) return <CenterScreenLoader />;

  if (user && can('orders.read') && can('orders.create') && !['SUPER ADMIN', 'ADMIN', 'CAIXA'].includes(user.role || "")) {
    return <><TableInvoiceHistory mesas={mesas} organizationId={user.organizationId || ''} /><CashierPOS
      mode="waiter"
      organizationId={user.organizationId || ''}
      userId={user.id}
      mesas={mesas.filter(mesa => mesa.number > 0)}
      loadingMesas={isLoading}
      caixaAberto
      onRefreshMesas={fetchMesas}
      onOpenCheckout={() => undefined}
      onPrintConsumption={() => undefined}
    /></>;
  }

  return (
    <div className="container mx-auto p-6">
      <Header />
      <TableInvoiceHistory mesas={mesas} organizationId={user?.organizationId || ''} />

      <MesaStatusTabs
        actions={can('tables.create') ? <TableAreaDialog onCreate={criarMesa} /> : undefined}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        mesas={mesas}
        mesasLivres={mesasLivres}
        mesasOcupadas={mesasOcupadas}
        mesasReservadas={mesasReservadas}
        user={user}
        onGerarQRCode={gerarQRCode}
        onFecharMesa={fecharMesa}
        onEliminarMesa={eliminarMesa}
        onFactMesa={GetFact}
        onTransferComplete={() => fetchMesas()}
      />


      {/* Modal de Pagamento — aparece ao clicar "Fechar Mesa" */}
      <ModalPagamento
        open={modalPagamento.open}
        mesaId={modalPagamento.mesaId}
        mesaNumber={modalPagamento.mesaNumber}
        organizationId={user?.organizationId ?? ''}
        onClose={() => setModalPagamento(prev => ({ ...prev, open: false }))}
        onSuccess={handlePagamentoSucesso}
      />
    </div>
  );
}

// Subcomponentes da página
const Header = () => <DashboardPageHeader title="Mesas" description="Gerencie mesas, reservas e códigos QR do restaurante." />;

