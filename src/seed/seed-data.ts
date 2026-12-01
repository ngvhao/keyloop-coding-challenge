// Fixed v4-format UUIDs so tests and README cURL examples can reference them.
export const SEED = {
  dealerships: {
    hanoi: '11111111-1111-4111-8111-000000000001',
    hcm: '11111111-1111-4111-8111-000000000002',
  },
  skills: {
    maintenance: '22222222-2222-4222-8222-000000000001',
    alignment: '22222222-2222-4222-8222-000000000002',
    evHighVoltage: '22222222-2222-4222-8222-000000000003',
  },
  // generalInspection is the inactive one.
  serviceTypes: {
    oilChange: '33333333-3333-4333-8333-000000000001',
    tyreRotation: '33333333-3333-4333-8333-000000000002',
    alignment: '33333333-3333-4333-8333-000000000003',
    evBatteryCheck: '33333333-3333-4333-8333-000000000004',
    generalInspection: '33333333-3333-4333-8333-000000000005',
  },
  bays: {
    hanoiMaintenanceA: '44444444-4444-4444-8444-000000000001',
    hanoiMaintenanceB: '44444444-4444-4444-8444-000000000002',
    hanoiAlignment: '44444444-4444-4444-8444-000000000003',
    hanoiEv: '44444444-4444-4444-8444-000000000004',
    hcmGeneral: '44444444-4444-4444-8444-000000000005',
  },
  technicians: {
    hanoiAlignmentTech: '55555555-5555-4555-8555-000000000001',
    hanoiMaintenanceTech: '55555555-5555-4555-8555-000000000002',
    hanoiEvTech: '55555555-5555-4555-8555-000000000003',
    hanoiShortShiftTech: '55555555-5555-4555-8555-000000000004',
    hanoiInactiveTech: '55555555-5555-4555-8555-000000000005',
    hcmGeneralTech: '55555555-5555-4555-8555-000000000006',
  },
  customers: {
    nguyenVanAn: '66666666-6666-4666-8666-000000000001',
    tranThiBinh: '66666666-6666-4666-8666-000000000002',
    leVanCuong: '66666666-6666-4666-8666-000000000003',
  },
  vehicles: {
    anSedan: '77777777-7777-4777-8777-000000000001',
    anSuv: '77777777-7777-4777-8777-000000000002',
    binhEv: '77777777-7777-4777-8777-000000000003',
    cuongHatchback: '77777777-7777-4777-8777-000000000004',
  },
} as const;

const S = SEED;
const { maintenance: M, alignment: A, evHighVoltage: EV } = S.skills;
const ST = S.serviceTypes;

export const seedRows = {
  dealerships: [
    {
      id: S.dealerships.hanoi,
      code: 'HN',
      name: 'Keyloop Hanoi',
      address: '1 Lang Ha, Hanoi',
    },
    {
      id: S.dealerships.hcm,
      code: 'HCM',
      name: 'Keyloop HCM',
      address: '1 Nguyen Hue, HCMC',
    },
  ],
  skills: [
    { id: M, code: 'MAINTENANCE', name: 'Maintenance' },
    { id: A, code: 'ALIGNMENT', name: 'Alignment' },
    { id: EV, code: 'EV_HIGH_VOLTAGE', name: 'EV high voltage' },
  ],
  service_types: [
    {
      id: ST.oilChange,
      code: 'OIL_CHANGE',
      name: 'Oil change',
      duration_minutes: 30,
      required_skill_id: M,
      is_active: true,
    },
    {
      id: ST.tyreRotation,
      code: 'TYRE_ROTATION',
      name: 'Tyre rotation',
      duration_minutes: 45,
      required_skill_id: M,
      is_active: true,
    },
    {
      id: ST.alignment,
      code: 'ALIGNMENT',
      name: 'Wheel alignment',
      duration_minutes: 60,
      required_skill_id: A,
      is_active: true,
    },
    {
      id: ST.evBatteryCheck,
      code: 'EV_BATTERY_CHECK',
      name: 'EV battery check',
      duration_minutes: 40,
      required_skill_id: EV,
      is_active: true,
    },
    {
      id: ST.generalInspection,
      code: 'GENERAL_INSPECTION',
      name: 'General inspection',
      duration_minutes: 90,
      required_skill_id: M,
      is_active: false,
    },
  ],
  service_bays: [
    {
      id: S.bays.hanoiMaintenanceA,
      dealership_id: S.dealerships.hanoi,
      name: 'HN Maintenance A',
      is_active: true,
    },
    {
      id: S.bays.hanoiMaintenanceB,
      dealership_id: S.dealerships.hanoi,
      name: 'HN Maintenance B',
      is_active: true,
    },
    {
      id: S.bays.hanoiAlignment,
      dealership_id: S.dealerships.hanoi,
      name: 'HN Alignment',
      is_active: true,
    },
    {
      id: S.bays.hanoiEv,
      dealership_id: S.dealerships.hanoi,
      name: 'HN EV',
      is_active: true,
    },
    {
      id: S.bays.hcmGeneral,
      dealership_id: S.dealerships.hcm,
      name: 'HCM General',
      is_active: true,
    },
  ],
  bay_service_types: [
    [
      S.bays.hanoiMaintenanceA,
      [ST.oilChange, ST.tyreRotation, ST.generalInspection],
    ],
    [S.bays.hanoiMaintenanceB, [ST.oilChange, ST.tyreRotation]],
    [S.bays.hanoiAlignment, [ST.alignment]],
    [S.bays.hanoiEv, [ST.evBatteryCheck]],
    [S.bays.hcmGeneral, Object.values(ST)],
  ] as [string, string[]][],
  // [id, dealership, name, active, skills, short shift]
  technicians: [
    [
      S.technicians.hanoiAlignmentTech,
      S.dealerships.hanoi,
      'Pham Van Duc',
      true,
      [A],
      false,
    ],
    [
      S.technicians.hanoiMaintenanceTech,
      S.dealerships.hanoi,
      'Hoang Minh Tuan',
      true,
      [M],
      false,
    ],
    [
      S.technicians.hanoiEvTech,
      S.dealerships.hanoi,
      'Vu Thi Lan',
      true,
      [EV, M],
      false,
    ],
    [
      S.technicians.hanoiShortShiftTech,
      S.dealerships.hanoi,
      'Do Quang Huy',
      true,
      [M],
      true,
    ],
    [
      S.technicians.hanoiInactiveTech,
      S.dealerships.hanoi,
      'Bui Van Nam',
      false,
      [M, A],
      false,
    ],
    [
      S.technicians.hcmGeneralTech,
      S.dealerships.hcm,
      'Ly Thanh Son',
      true,
      [M, A, EV],
      false,
    ],
  ] as [string, string, string, boolean, string[], boolean][],
  customers: [
    {
      id: S.customers.nguyenVanAn,
      full_name: 'Nguyen Van An',
      phone: '+84901000001',
      email: 'an@example.com',
    },
    {
      id: S.customers.tranThiBinh,
      full_name: 'Tran Thi Binh',
      phone: '+84901000002',
      email: 'binh@example.com',
    },
    {
      id: S.customers.leVanCuong,
      full_name: 'Le Van Cuong',
      phone: '+84901000003',
      email: 'cuong@example.com',
    },
  ],
  vehicles: [
    {
      id: S.vehicles.anSedan,
      customer_id: S.customers.nguyenVanAn,
      vin: '1HGBH41JXMN109186',
      plate_number: '30A-111.11',
      make: 'Honda',
      model: 'Civic',
      year: 2021,
    },
    {
      id: S.vehicles.anSuv,
      customer_id: S.customers.nguyenVanAn,
      vin: 'JTDKB20U793501234',
      plate_number: '30A-222.22',
      make: 'Toyota',
      model: 'Fortuner',
      year: 2020,
    },
    {
      id: S.vehicles.binhEv,
      customer_id: S.customers.tranThiBinh,
      vin: 'LVSHCAMB1CF123456',
      plate_number: '51K-333.33',
      make: 'VinFast',
      model: 'VF 8',
      year: 2023,
    },
    {
      id: S.vehicles.cuongHatchback,
      customer_id: S.customers.leVanCuong,
      vin: 'MALBB51BLEM123456',
      plate_number: '51H-444.44',
      make: 'Hyundai',
      model: 'i10',
      year: 2019,
    },
  ],
};
