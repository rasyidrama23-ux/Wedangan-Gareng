import { MenuItem, PosState, TableItem } from '../types/pos';

export const INITIAL_MENU: MenuItem[] = [
  // Nasi Kucing
  {
    id: 'menu_nk_teri',
    name: 'Nasi Kucing Teri',
    category: 'Nasi Kucing',
    price: 4000,
    stock: 48,
    unit: 'bungkus',
    description: 'Nasi pulen hangat dengan sambal teri medan khas Solo',
  },
  {
    id: 'menu_nk_oseng',
    name: 'Nasi Kucing Oseng Tempe',
    category: 'Nasi Kucing',
    price: 4000,
    stock: 42,
    unit: 'bungkus',
    description: 'Nasi kucing lauk orek tempe manis pedas daun salam',
  },
  {
    id: 'menu_nk_bandeng',
    name: 'Nasi Kucing Sambal Bandeng',
    category: 'Nasi Kucing',
    price: 5000,
    stock: 30,
    unit: 'bungkus',
    description: 'Bandeng suwir tumis cabai hijau dan kemangi',
  },
  {
    id: 'menu_nk_kikil',
    name: 'Nasi Kucing Kikil Pedas',
    category: 'Nasi Kucing',
    price: 5500,
    stock: 25,
    unit: 'bungkus',
    description: 'Oseng kikil sapi empuk bumbu kecap pedas',
  },

  // Sundukan & Sate
  {
    id: 'menu_sate_usus',
    name: 'Sate Usus',
    category: 'Sundukan & Sate',
    price: 3000,
    stock: 65,
    unit: 'tusuk',
    description: 'Usus ayam ungkep bumbu kuning gurih manis',
  },
  {
    id: 'menu_sate_puyuh',
    name: 'Sate Telur Puyuh',
    category: 'Sundukan & Sate',
    price: 4000,
    stock: 50,
    unit: 'tusuk',
    description: 'Telur puyuh bacem cokelat legit isi 3 butir',
  },
  {
    id: 'menu_sate_ati',
    name: 'Sate Ati Ampela',
    category: 'Sundukan & Sate',
    price: 4000,
    stock: 38,
    unit: 'tusuk',
    description: 'Ati ampela bacem siap bakar arang',
  },
  {
    id: 'menu_sate_kerang',
    name: 'Sate Kerang',
    category: 'Sundukan & Sate',
    price: 3500,
    stock: 34,
    unit: 'tusuk',
    description: 'Kerang dara bumbu kecap manis gurih',
  },
  {
    id: 'menu_sate_keong',
    name: 'Sate Keong Pedas',
    category: 'Sundukan & Sate',
    price: 4000,
    stock: 28,
    unit: 'tusuk',
    description: 'Sate keong sawah rica-rica pedas mantap',
  },
  {
    id: 'menu_kepala_ayam',
    name: 'Kepala Ayam Bacem',
    category: 'Sundukan & Sate',
    price: 6000,
    stock: 20,
    unit: 'pcs',
    description: 'Kepala ayam kampung bacem empuk',
  },

  // Gorengan & Bakar
  {
    id: 'menu_tahu_bacem',
    name: 'Tahu Bacem',
    category: 'Gorengan & Bakar',
    price: 3000,
    stock: 50,
    unit: 'pcs',
    description: 'Tahu sutra bacem gula jawa dan ketumbar',
  },
  {
    id: 'menu_tempe_bacem',
    name: 'Tempe Bacem',
    category: 'Gorengan & Bakar',
    price: 3000,
    stock: 50,
    unit: 'pcs',
    description: 'Tempe kedelai tebal bacem manis gurih',
  },
  {
    id: 'menu_tempe_mendoan',
    name: 'Tempe Mendoan',
    category: 'Gorengan & Bakar',
    price: 2500,
    stock: 60,
    unit: 'pcs',
    description: 'Tempe goreng tepung daun kucai hangat',
  },
  {
    id: 'menu_bakwan_jagung',
    name: 'Bakwan Jagung / Pia-Pia',
    category: 'Gorengan & Bakar',
    price: 2500,
    stock: 45,
    unit: 'pcs',
    description: 'Gorengan sayur renyah dengan cabai rawit',
  },
  {
    id: 'menu_pisang_goreng',
    name: 'Pisang Goreng Kipas',
    category: 'Gorengan & Bakar',
    price: 3500,
    stock: 30,
    unit: 'pcs',
    description: 'Pisang kepok kuning manis goreng renyah',
  },
  {
    id: 'menu_jadah_bakar',
    name: 'Jadah Bakar Keju Cokelat',
    category: 'Gorengan & Bakar',
    price: 6000,
    stock: 24,
    unit: 'porsi',
    description: 'Ketan bakar arang gurih dengan taburan keju & meses',
  },

  // Wedang & Minuman
  {
    id: 'menu_wedang_jahe',
    name: 'Wedang Jahe Geprek',
    category: 'Wedang & Minuman',
    price: 6000,
    stock: 50,
    unit: 'gelas',
    description: 'Jahe emprit bakar geprek dan gula batu hangat',
  },
  {
    id: 'menu_teh_kampul',
    name: 'Teh Kampul Solo',
    category: 'Wedang & Minuman',
    price: 5000,
    stock: 70,
    unit: 'gelas',
    description: 'Teh tubruk sepet wangi Solo dengan irisan jeruk nipis',
  },
  {
    id: 'menu_kopi_jos',
    name: 'Kopi Jos',
    category: 'Wedang & Minuman',
    price: 7000,
    stock: 40,
    unit: 'gelas',
    description: 'Kopi hitam tubruk panas celup bara arang membara',
  },
  {
    id: 'menu_wedang_uwuh',
    name: 'Wedang Uwuh Komplit',
    category: 'Wedang & Minuman',
    price: 8000,
    stock: 35,
    unit: 'gelas',
    description: 'Rempah secang, cengkeh, kayu manis, kapulaga & gula batu',
  },
  {
    id: 'menu_susu_jahe',
    name: 'Susu Jahe Hangat',
    category: 'Wedang & Minuman',
    price: 7500,
    stock: 35,
    unit: 'gelas',
    description: 'Perpaduan jahe geprek pedas dan susu kental manis',
  },
  {
    id: 'menu_es_teh',
    name: 'Es Teh Manis Jumbo',
    category: 'Wedang & Minuman',
    price: 4500,
    stock: 80,
    unit: 'gelas',
    description: 'Teh oplosan khas Solo dingin menyegarkan',
  },

  // Paket Hemat
  {
    id: 'menu_paket_kenyang',
    name: 'Paket Gareng Kenyang',
    category: 'Paket Hemat',
    price: 17500,
    stock: 20,
    unit: 'paket',
    description: '2 Nasi Kucing + 2 Sate Pilihan + 1 Teh Kampul Solo',
  },
  {
    id: 'menu_paket_berdua',
    name: 'Paket Nongkrong Berdua',
    category: 'Paket Hemat',
    price: 32000,
    stock: 15,
    unit: 'paket',
    description: '4 Nasi Kucing + 4 Gorengan/Sate + 2 Wedang Jahe',
  },
];

export function createInitialPosState(): PosState {
  const now = Date.now();
  const minsAgo = (m: number) => new Date(now - m * 60000).toISOString();
  const todayStr = (() => {
    const d = new Date(now);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
  })();

  const tables: TableItem[] = [
    ...Array.from({ length: 10 }, (_, i) => ({
      id: `tbl_${String(i + 1).padStart(2, '0')}`,
      name: `Meja ${String(i + 1).padStart(2, '0')}`,
      area: 'Reguler' as const,
      capacity: 4,
      status: 'available' as const,
    })),
    ...Array.from({ length: 4 }, (_, i) => ({
      id: `les_${i + 1}`,
      name: `Lesehan ${i + 1}`,
      area: 'Lesehan' as const,
      capacity: 6,
      status: 'available' as const,
    })),
    ...Array.from({ length: 3 }, (_, i) => ({
      id: `ter_${i + 1}`,
      name: `Teras ${i + 1}`,
      area: 'Teras' as const,
      capacity: 4,
      status: 'available' as const,
    })),
  ];

  // Set 2 occupied tables (Open Bill)
  tables[1] = {
    ...tables[1],
    status: 'occupied',
    activeOrderId: 'ord_demo_open_1',
  };
  tables[10] = {
    ...tables[10], // Lesehan 1
    status: 'occupied',
    activeOrderId: 'ord_demo_open_2',
  };

  // Set 2 reserved tables
  tables[3] = {
    ...tables[3], // Meja 04
    status: 'reserved',
    reservation: {
      id: 'res_demo_1',
      customerName: 'Mas Bagus & Rekan',
      whatsapp: '0812-2654-8810',
      arrivalTime: '20:30',
      pax: 4,
      notes: 'Minta dekat colokan listrik, jahe jangan terlalu pedas',
      dpAmount: 50000,
      dpMethod: 'cash',
      createdAt: minsAgo(95),
    },
  };
  tables[12] = {
    ...tables[12], // Lesehan 3
    status: 'reserved',
    reservation: {
      id: 'res_demo_2',
      customerName: 'Mbak Sekar (Komunitas)',
      whatsapp: '0856-4711-2309',
      arrivalTime: '21:00',
      pax: 6,
      notes: 'Rayakan ulang tahun kecil, siapkan jadah bakar 2 porsi',
      dpAmount: 75000,
      dpMethod: 'transfer',
      createdAt: minsAgo(120),
    },
  };

  const orders: PosState['orders'] = [
    {
      id: 'ord_demo_open_1',
      orderNumber: 'WG-0014',
      type: 'dine_in',
      tableId: 'tbl_02',
      tableName: 'Meja 02',
      customerName: 'Pak Hendro',
      pax: 3,
      items: [
        { id: 'oi_1', menuItemId: 'menu_nk_teri', name: 'Nasi Kucing Teri', price: 4000, quantity: 3 },
        { id: 'oi_2', menuItemId: 'menu_sate_usus', name: 'Sate Usus', price: 3000, quantity: 4, note: 'Bakar kering' },
        { id: 'oi_3', menuItemId: 'menu_tempe_mendoan', name: 'Tempe Mendoan', price: 2500, quantity: 4 },
        { id: 'oi_4', menuItemId: 'menu_teh_kampul', name: 'Teh Kampul Solo', price: 5000, quantity: 2 },
        { id: 'oi_5', menuItemId: 'menu_kopi_jos', name: 'Kopi Jos', price: 7000, quantity: 1 },
      ],
      discountType: 'nominal',
      discountValue: 0,
      dpAmount: 0,
      status: 'open',
      createdAt: minsAgo(42),
      updatedAt: minsAgo(12),
    },
    {
      id: 'ord_demo_open_2',
      orderNumber: 'WG-0015',
      type: 'dine_in',
      tableId: 'les_1',
      tableName: 'Lesehan 1',
      customerName: 'Rombongan Mas Dimas',
      pax: 5,
      items: [
        { id: 'oi_6', menuItemId: 'menu_nk_oseng', name: 'Nasi Kucing Oseng Tempe', price: 4000, quantity: 4 },
        { id: 'oi_7', menuItemId: 'menu_nk_bandeng', name: 'Nasi Kucing Sambal Bandeng', price: 5000, quantity: 2, note: 'Sambal pisah' },
        { id: 'oi_8', menuItemId: 'menu_sate_puyuh', name: 'Sate Telur Puyuh', price: 4000, quantity: 5 },
        { id: 'oi_9', menuItemId: 'menu_tahu_bacem', name: 'Tahu Bacem', price: 3000, quantity: 4 },
        { id: 'oi_10', menuItemId: 'menu_wedang_jahe', name: 'Wedang Jahe Geprek', price: 6000, quantity: 3 },
        { id: 'oi_11', menuItemId: 'menu_wedang_uwuh', name: 'Wedang Uwuh Komplit', price: 8000, quantity: 2 },
      ],
      discountType: 'nominal',
      discountValue: 0,
      dpAmount: 0,
      status: 'open',
      createdAt: minsAgo(25),
      updatedAt: minsAgo(8),
    },
    {
      id: 'ord_demo_paid_1',
      orderNumber: 'WG-0012',
      type: 'dine_in',
      tableId: 'tbl_05',
      tableName: 'Meja 05',
      customerName: 'Mas Aditya',
      pax: 2,
      items: [
        { id: 'oi_12', menuItemId: 'menu_nk_teri', name: 'Nasi Kucing Teri', price: 4000, quantity: 2 },
        { id: 'oi_13', menuItemId: 'menu_sate_puyuh', name: 'Sate Telur Puyuh', price: 4000, quantity: 2 },
        { id: 'oi_14', menuItemId: 'menu_kopi_jos', name: 'Kopi Jos', price: 7000, quantity: 2 },
      ],
      discountType: 'nominal',
      discountValue: 0,
      dpAmount: 0,
      status: 'paid',
      createdAt: minsAgo(140),
      updatedAt: minsAgo(105),
      payment: {
        receiptNumber: 'INV-260012',
        paidAt: minsAgo(105),
        mode: 'full',
        method: 'cash',
        totalBeforeDp: 30000,
        dpDeducted: 0,
        amountDue: 30000,
        amountPaid: 50000,
        change: 20000,
      },
    },
    {
      id: 'ord_demo_paid_2',
      orderNumber: 'WG-0013',
      type: 'takeaway',
      customerName: 'Bu Ratna (Bungkus)',
      items: [
        { id: 'oi_15', menuItemId: 'menu_paket_kenyang', name: 'Paket Gareng Kenyang', price: 17500, quantity: 2 },
        { id: 'oi_16', menuItemId: 'menu_tempe_mendoan', name: 'Tempe Mendoan', price: 2500, quantity: 4 },
      ],
      discountType: 'nominal',
      discountValue: 0,
      dpAmount: 0,
      status: 'paid',
      createdAt: minsAgo(75),
      updatedAt: minsAgo(68),
      payment: {
        receiptNumber: 'INV-260013',
        paidAt: minsAgo(68),
        mode: 'full',
        method: 'qris',
        totalBeforeDp: 45000,
        dpDeducted: 0,
        amountDue: 45000,
        amountPaid: 45000,
        change: 0,
      },
    },
  ];

  const purchases: PosState['purchases'] = [
    {
      id: 'pur_demo_1',
      purchaseNumber: 'PO-0001',
      date: todayStr,
      supplier: 'Pasar Legi Solo',
      items: [
        { id: 'pi_1', name: 'Beras Pulen C4', quantity: 10, unit: 'kg', unitPrice: 14500, subtotal: 145000 },
        { id: 'pi_2', name: 'Jahe Emprit Segar', quantity: 3, unit: 'kg', unitPrice: 28000, subtotal: 84000 },
        { id: 'pi_3', name: 'Tempe Kedelai Papan', quantity: 20, unit: 'pcs', unitPrice: 3500, subtotal: 70000 },
      ],
      totalAmount: 299000,
      fundingSource: 'main_cash',
      notes: 'Belanja pagi bahan pokok',
      createdAt: minsAgo(360),
    },
    {
      id: 'pur_demo_2',
      purchaseNumber: 'PO-0002',
      date: todayStr,
      supplier: 'Agen Gas & Es Balok',
      items: [
        { id: 'pi_4', name: 'Gas LPG 3 kg', quantity: 2, unit: 'tabung', unitPrice: 21000, subtotal: 42000 },
        { id: 'pi_5', name: 'Es Batu Kristal', quantity: 3, unit: 'bungkus', unitPrice: 8000, subtotal: 24000 },
      ],
      totalAmount: 66000,
      fundingSource: 'cash_drawer',
      notes: 'Pengisian sore sebelum buka',
      createdAt: minsAgo(180),
    },
  ];

  const openingCash = 300000;

  const cashFlows: PosState['cashFlows'] = [
    {
      id: 'cf_demo_1',
      timestamp: minsAgo(180),
      type: 'out',
      source: 'purchase',
      category: 'Kulakan Kas Laci',
      description: 'PO-0002 · Agen Gas & Es Balok (Gas LPG & Es Batu)',
      amount: 66000,
      referenceId: 'pur_demo_2',
    },
    {
      id: 'cf_demo_2',
      timestamp: minsAgo(105),
      type: 'in',
      source: 'pos_sale',
      category: 'Penjualan Tunai',
      description: 'INV-260012 · Meja 05 (Mas Aditya)',
      amount: 30000,
      referenceId: 'ord_demo_paid_1',
    },
    {
      id: 'cf_demo_3',
      timestamp: minsAgo(95),
      type: 'in',
      source: 'reservation_dp',
      category: 'DP Reservasi Tunai',
      description: 'Meja 04 · Mas Bagus & Rekan (20:30)',
      amount: 50000,
      referenceId: 'res_demo_1',
    },
  ];

  return {
    tables,
    menu: INITIAL_MENU,
    orders,
    purchases,
    cashFlows,
    openingCash,
    shiftClosings: [],
  };
}
