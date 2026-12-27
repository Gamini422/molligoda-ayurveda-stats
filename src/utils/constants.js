/**
 * Preserved domain constants from the original Molligoda District Ayurveda Hospital system.
 * Do NOT change default IDs or month letters — historical RTDB records depend on them.
 */

export const DEPT_NAME_SI = 'බස්නාහිර පළාත් ආයුර්වේද දෙපාර්තමේන්තුව';
export const DEPT_NAME_EN = 'Department of Ayurveda - Western Province';
export const HOSPITAL_NAME_SI = 'මොල්ලිගොඩ දිස්ත්‍රික් ආයුර්වේද රෝහල';
export const HOSPITAL_NAME_EN = 'District Ayurveda Hospital - Molligoda';

// Month letters excluding 'I' (Jan=A, Feb=B, Mar=C, Apr=D, May=E, Jun=F, Jul=G, Aug=H, Sep=J, Oct=K, Nov=L, Dec=M)
export const PK_MONTH_LETTERS_NO_I = [
  'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'J', 'K', 'L', 'M',
];

export const SINHALA_MONTHS = [
  'ජනවාරි', 'පෙබරවාරි', 'මාර්තු', 'අප්‍රේල්', 'මැයි', 'ජූනි',
  'ජූලි', 'අගෝස්තු', 'සැප්තැම්බර්', 'ඔක්තෝබර්', 'නොවැම්බර්', 'දෙසැම්බර්',
];

export const SINHALA_MONTHS_SHORT = [
  'ජන', 'පෙබ', 'මාර්', 'අප්‍රේ', 'මැයි', 'ජූනි',
  'ජූලි', 'අගෝ', 'සැප්', 'ඔක්', 'නොවැ', 'දෙසැ',
];

export const DEFAULT_CLINICS = [
  {
    id: 'c_opd',
    name: 'බාහිර රෝගී අංශය (OPD)',
    pin: '1234',
    doctor: 'වෛද්‍ය කාර්ය මණ්ඩලය',
    schedule: 'දිනපතා පෙ.ව. 8.00 - ප.ව. 4.00',
    active: true,
  },
  {
    id: 'c_arthritis',
    name: 'සන්ධි රෝග සායනය (Arthritis Clinic)',
    pin: '1234',
    doctor: 'වෛද්‍ය ඒ. පෙරේරා',
    schedule: 'සඳුදා සහ බ්‍රහස්පතින්දා',
    active: true,
  },
  {
    id: 'c_skin',
    name: 'චර්ම රෝග සායනය (Skin Clinic)',
    pin: '1234',
    doctor: 'වෛද්‍ය එස්. විජේසිංහ',
    schedule: 'අඟහරුවාදා',
    active: true,
  },
  {
    id: 'c_diabetes',
    name: 'දියවැඩියා සහ අධි රුධිර පීඩන සායනය',
    pin: '1234',
    doctor: 'වෛද්‍ය එම්. රණසිංහ',
    schedule: 'බදාදා සහ සිකුරාදා',
    active: true,
  },
];

export const DEFAULT_WARD_SETTINGS = {
  w_male: {
    id: 'w_male',
    name: 'පිරිමි වාට්ටුව (Male Ward)',
    doctor: 'වෛද්‍ය එන්. ජයවර්ධන',
    pin: '1234',
    beds: 20,
  },
  w_female: {
    id: 'w_female',
    name: 'ගැහැණු වාට්ටුව (Female Ward)',
    doctor: 'වෛද්‍ය ආර්. සමරකෝන්',
    pin: '1234',
    beds: 20,
  },
};

export const DEFAULT_PK_SETTINGS = {
  id: 'pk_unit',
  name: 'පංචකර්ම ගෙවන ඒකකය',
  doctor: 'වෛද්‍ය කේ. ද සිල්වා',
  pin: '1234',
  roomChargeLocal: 2500,
  roomChargeForeign: 6000,
  roomNames: ['කාමර 01', 'කාමර 02', 'කාමර 03', 'කාමර 04', 'කාමර 05', 'කාමර 06'],
  rooms: [
    { id: 'room_1', name: 'කාමර 01', enabled: true, localDaily: 2500, localPackage: 7500, foreignDaily: 6000, foreignPackage: 18000 },
    { id: 'room_2', name: 'කාමර 02', enabled: true, localDaily: 2500, localPackage: 7500, foreignDaily: 6000, foreignPackage: 18000 },
    { id: 'room_3', name: 'කාමර 03', enabled: true, localDaily: 2500, localPackage: 7500, foreignDaily: 6000, foreignPackage: 18000 },
    { id: 'room_4', name: 'කාමර 04', enabled: true, localDaily: 2500, localPackage: 7500, foreignDaily: 6000, foreignPackage: 18000 },
    { id: 'room_5', name: 'කාමර 05', enabled: true, localDaily: 2500, localPackage: 7500, foreignDaily: 6000, foreignPackage: 18000 },
    { id: 'room_6', name: 'කාමර 06', enabled: true, localDaily: 2500, localPackage: 7500, foreignDaily: 6000, foreignPackage: 18000 },
  ],
  treatments: [
    {
      id: 't_1',
      name: 'ඒකාංග නාඩි ස්වේදය (Ekanga Nadi Sweda)',
      localFee: 1200,
      localPkg3Fee: 3000,
      foreignFee: 3000,
      foreignPkg3Fee: 7500,
    },
    {
      id: 't_2',
      name: 'සර්වාංග අභ්‍යංගය (Full Body Therapy)',
      localFee: 2500,
      localPkg3Fee: 6500,
      foreignFee: 6000,
      foreignPkg3Fee: 15500,
    },
    {
      id: 't_3',
      name: 'ශිරෝධාරා ප්‍රතිකාරය (Shirodhara)',
      localFee: 3000,
      localPkg3Fee: 8000,
      foreignFee: 7500,
      foreignPkg3Fee: 19500,
    },
    {
      id: 't_4',
      name: 'වාෂ්ප ස්වේදය (Steam Bath)',
      localFee: 1000,
      localPkg3Fee: 2500,
      foreignFee: 2500,
      foreignPkg3Fee: 6500,
    },
    {
      id: 't_5',
      name: 'කටි වස්ති / ජානු වස්ති (Kati / Janu Vasti)',
      localFee: 1800,
      localPkg3Fee: 4800,
      foreignFee: 4500,
      foreignPkg3Fee: 12000,
    },
    {
      id: 't_6',
      name: 'නස්‍ය කර්මය (Nasya Karma)',
      localFee: 1500,
      localPkg3Fee: 4000,
      foreignFee: 3500,
      foreignPkg3Fee: 9000,
    },
  ],
};
