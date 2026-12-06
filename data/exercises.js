window.IRONLOG_DEFAULTS = (function () {
  const MUSCLE_GROUPS = [
    'Pecho',
    'Espalda',
    'Pierna','Cuádriceps','Isquios','Glúteos','Gemelos',
    'Hombro','Hombros',
    'Bíceps',
    'Tríceps',
    'Core'
  ];

  const INITIAL_EXERCISES = [
    // Pecho (6)
    { id: 'ex-press-banca', name: 'Press banca con barra', muscle: 'Pecho', equipment: 'Barra', custom: false, videoId: "nz_XDfhZBC8"},
    { id: 'ex-press-inclinado-manc', name: 'Press inclinado con mancuernas', muscle: 'Pecho', equipment: 'Mancuernas', custom: false, videoId: "iOiBOtduq4Q"},
    { id: 'ex-peck-deck', name: 'Aperturas en máquina (Peck Deck)', muscle: 'Pecho', equipment: 'Máquina', custom: false, videoId: "ze4JaQCcGLg"},
    { id: 'ex-fondos-pecho', name: 'Fondos en paralelas', muscle: 'Pecho', equipment: 'Peso corporal', custom: false, videoId: "gPwD6b4hFZg"},
    { id: 'ex-press-pecho-maq', name: 'Press de pecho en máquina', muscle: 'Pecho', equipment: 'Máquina', custom: false, videoId: "zgP-UCKGe24"},
    { id: 'ex-cruce-poleas', name: 'Cruce de poleas', muscle: 'Pecho', equipment: 'Polea', custom: false, videoId: "Lqh8SnWXBHs"},

    // Espalda (6)
    { id: 'ex-jalon-pecho', name: 'Jalón al pecho en polea', muscle: 'Espalda', equipment: 'Polea', custom: false, videoId: "gNFMkFL5yPQ"},
    { id: 'ex-remo-barra', name: 'Remo con barra', muscle: 'Espalda', equipment: 'Barra', custom: false, videoId: "uc4El_EHhMk"},
    { id: 'ex-remo-gironda', name: 'Remo en polea baja (Gironda)', muscle: 'Espalda', equipment: 'Polea', custom: false, videoId: "lp8H3_7WZ4Q"},
    { id: 'ex-dominadas', name: 'Dominadas', muscle: 'Espalda', equipment: 'Peso corporal', custom: false, videoId: "vw5Xmu5CIew"},
    { id: 'ex-remo-mancuerna', name: 'Remo unilateral con mancuerna', muscle: 'Espalda', equipment: 'Mancuernas', custom: false, videoId: "xIjW4nmaIOo"},
    { id: 'ex-pullover-polea', name: 'Pull-over en polea alta', muscle: 'Espalda', equipment: 'Polea', custom: false, videoId: "b85nuVcpnlo"},

    // Pierna (8)
    { id: 'ex-sentadilla-barra', name: 'Sentadilla con barra', muscle: 'Pierna', equipment: 'Barra', custom: false, videoId: "oO66tAzo3GM"},
    { id: 'ex-prensa-piernas', name: 'Prensa de piernas', muscle: 'Pierna', equipment: 'Máquina', custom: false, videoId: "xR5GRg_E6kk"},
    { id: 'ex-peso-muerto-rumano', name: 'Peso muerto rumano', muscle: 'Pierna', equipment: 'Barra', custom: false, videoId: "fKWeeTI8jlQ"},
    { id: 'ex-ext-cuadriceps', name: 'Extensión de cuádriceps', muscle: 'Pierna', equipment: 'Máquina', custom: false, videoId: "_0yqJNZZiLg"},
    { id: 'ex-curl-femoral', name: 'Curl femoral tumbado', muscle: 'Pierna', equipment: 'Máquina', custom: false, videoId: "NXzPixtC-Ak"},
    { id: 'ex-zancadas', name: 'Zancadas con mancuernas', muscle: 'Pierna', equipment: 'Mancuernas', custom: false, videoId: "qQyCK_rxzN0"},
    { id: 'ex-hip-thrust', name: 'Hip Thrust con barra', muscle: 'Pierna', equipment: 'Barra', custom: false, videoId: "URXoPVGbd3o"},
    { id: 'ex-gemelos-pie', name: 'Elevación de talones de pie (Gemelos)', muscle: 'Pierna', equipment: 'Máquina', custom: false, videoId: "yPtm_1KTleA"},

    // Hombro (6)
    { id: 'ex-press-militar', name: 'Press militar con barra', muscle: 'Hombro', equipment: 'Barra', custom: false, videoId: "r674JeY19RU"},
    { id: 'ex-press-hombro-manc', name: 'Press de hombro con mancuernas', muscle: 'Hombro', equipment: 'Mancuernas', custom: false, videoId: "JAA855alyw4"},
    { id: 'ex-elev-laterales-manc', name: 'Elevaciones laterales con mancuernas', muscle: 'Hombro', equipment: 'Mancuernas', custom: false, videoId: "pgrWjBfaFe8"},
    { id: 'ex-elev-laterales-polea', name: 'Elevaciones laterales en polea', muscle: 'Hombro', equipment: 'Polea', custom: false, videoId: "BGw_YA3KiHs"},
    { id: 'ex-pajaros-maquina', name: 'Pájaros en máquina (Deltoide posterior)', muscle: 'Hombro', equipment: 'Máquina', custom: false, videoId: "jWOwdMdtAfk"},
    { id: 'ex-face-pull', name: 'Face Pull en polea', muscle: 'Hombro', equipment: 'Polea', custom: false, videoId: "_FPAc2ABm5o"},

    // Bíceps (5)
    { id: 'ex-curl-barra-z', name: 'Curl de bíceps con barra Z', muscle: 'Bíceps', equipment: 'Barra', custom: false, videoId: "zG2xJ0Q5QtI"},
    { id: 'ex-curl-alterno-manc', name: 'Curl alterno con mancuernas', muscle: 'Bíceps', equipment: 'Mancuernas', custom: false, videoId: "M2Nbw9tunoY"},
    { id: 'ex-curl-martillo', name: 'Curl martillo con mancuernas', muscle: 'Bíceps', equipment: 'Mancuernas', custom: false, videoId: "zC3nLlEvin4"},
    { id: 'ex-curl-scott', name: 'Curl en banco Scott (Predicador)', muscle: 'Bíceps', equipment: 'Barra', custom: false, videoId: "PIRJogU2-dw"},
    { id: 'ex-curl-polea', name: 'Curl de bíceps en polea baja', muscle: 'Bíceps', equipment: 'Polea', custom: false, videoId: "Y5kR2RY3EAQ"},

    // Tríceps (5)
    { id: 'ex-triceps-cuerda', name: 'Extensión de tríceps en polea con cuerda', muscle: 'Tríceps', equipment: 'Polea', custom: false, videoId: "qHDrQglWgS4"},
    { id: 'ex-press-frances', name: 'Press francés con barra Z', muscle: 'Tríceps', equipment: 'Barra', custom: false, videoId: "lUCoq2zy8Dk"},
    { id: 'ex-fondos-triceps', name: 'Fondos de tríceps en máquina', muscle: 'Tríceps', equipment: 'Máquina', custom: false, videoId: "bvMPRirjeHk"},
    { id: 'ex-ext-cabeza-manc', name: 'Extensión sobre cabeza con mancuerna', muscle: 'Tríceps', equipment: 'Mancuernas', custom: false, videoId: "dsRbS_em7D8"},
    { id: 'ex-patada-polea', name: 'Patada de tríceps en polea', muscle: 'Tríceps', equipment: 'Polea', custom: false, videoId: "DYsQWSbj7UM"},

    // Core (4)
    { id: 'ex-crunch-polea', name: 'Crunch en polea alta', muscle: 'Core', equipment: 'Polea', custom: false, videoId: "8-YXT-WxSl0"},
    { id: 'ex-elev-piernas', name: 'Elevación de piernas colgado', muscle: 'Core', equipment: 'Peso corporal', custom: false, videoId: "rbOJSK07AGA"},
    { id: 'ex-plancha', name: 'Plancha abdominal', muscle: 'Core', equipment: 'Peso corporal', custom: false, videoId: "WUk9rd-rI7Y"},
    { id: 'ex-rueda-ab', name: 'Rueda abdominal (Ab Wheel)', muscle: 'Core', equipment: 'Peso corporal', custom: false, videoId: "vncVOEtMhpk"}
  ];

  const INITIAL_ROUTINES = [
    {
      id: 'rt-push',
      name: 'Empuje / Push',
      notes: 'Pecho, hombro anterior/lateral y tríceps',
      exercises: [
        { exerciseId: 'ex-press-banca', sets: 4, restSec: 120 },
        { exerciseId: 'ex-press-inclinado-manc', sets: 3, restSec: 90 },
        { exerciseId: 'ex-press-hombro-manc', sets: 3, restSec: 90 },
        { exerciseId: 'ex-elev-laterales-manc', sets: 4, restSec: 60 },
        { exerciseId: 'ex-triceps-cuerda', sets: 3, restSec: 60 }
      ]
    },
    {
      id: 'rt-pull',
      name: 'Tirón / Pull',
      notes: 'Espalda, deltoide posterior y bíceps',
      exercises: [
        { exerciseId: 'ex-jalon-pecho', sets: 4, restSec: 90 },
        { exerciseId: 'ex-remo-barra', sets: 3, restSec: 120 },
        { exerciseId: 'ex-remo-gironda', sets: 3, restSec: 90 },
        { exerciseId: 'ex-face-pull', sets: 3, restSec: 60 },
        { exerciseId: 'ex-curl-barra-z', sets: 3, restSec: 60 },
        { exerciseId: 'ex-curl-martillo', sets: 3, restSec: 60 }
      ]
    },
    {
      id: 'rt-legs',
      name: 'Pierna',
      notes: 'Cuádriceps, femoral, glúteo y gemelos',
      exercises: [
        { exerciseId: 'ex-sentadilla-barra', sets: 4, restSec: 180 },
        { exerciseId: 'ex-peso-muerto-rumano', sets: 3, restSec: 120 },
        { exerciseId: 'ex-prensa-piernas', sets: 3, restSec: 120 },
        { exerciseId: 'ex-ext-cuadriceps', sets: 3, restSec: 60 },
        { exerciseId: 'ex-curl-femoral', sets: 3, restSec: 60 },
        { exerciseId: 'ex-gemelos-pie', sets: 4, restSec: 60 }
      ]
    }
  ];

  const EXTRA_EXERCISES = [
  {
    "id": "ex-plus-01",
    "name": "Press banca con mancuernas",
    "muscle": "Pecho",
    "equipment": "Mancuernas",
    "custom": false, "videoId": "jG1wovaMxw4"},
  {
    "id": "ex-plus-02",
    "name": "Press declinado con barra",
    "muscle": "Pecho",
    "equipment": "Barra",
    "custom": false, "videoId": "qS-6Jeo2X_8"},
  {
    "id": "ex-plus-03",
    "name": "Press declinado con mancuernas",
    "muscle": "Pecho",
    "equipment": "Mancuernas",
    "custom": false, "videoId": "tqDQNwGXeJk"},
  {
    "id": "ex-plus-04",
    "name": "Press en máquina convergente",
    "muscle": "Pecho",
    "equipment": "Máquina",
    "custom": false, "videoId": "vnd-GBtTMLI"},
  {
    "id": "ex-plus-05",
    "name": "Press con agarre cerrado",
    "muscle": "Pecho",
    "equipment": "Barra",
    "custom": false, "videoId": "nEF0bv2FW94"},
  {
    "id": "ex-plus-06",
    "name": "Flexiones inclinadas",
    "muscle": "Pecho",
    "equipment": "Peso corporal",
    "custom": false, "videoId": "bcO_fJsWgYg"},
  {
    "id": "ex-plus-07",
    "name": "Flexiones declinadas",
    "muscle": "Pecho",
    "equipment": "Peso corporal",
    "custom": false, "videoId": "xoX1nSewXgA"},
  {
    "id": "ex-plus-08",
    "name": "Aperturas con mancuernas",
    "muscle": "Pecho",
    "equipment": "Mancuernas",
    "custom": false, "videoId": "vE9KK77nddw"},
  {
    "id": "ex-plus-09",
    "name": "Cruce de poleas de abajo arriba",
    "muscle": "Pecho",
    "equipment": "Polea",
    "custom": false, "videoId": "eQ_NBB6OBH4"},
  {
    "id": "ex-plus-10",
    "name": "Cruce de poleas de arriba abajo",
    "muscle": "Pecho",
    "equipment": "Polea",
    "custom": false, "videoId": "hhruLxo9yZU"},
  {
    "id": "ex-plus-11",
    "name": "Remo con pecho apoyado",
    "muscle": "Espalda",
    "equipment": "Máquina",
    "custom": false, "videoId": "FU6YQawma2Q"},
  {
    "id": "ex-plus-12",
    "name": "Remo en T",
    "muscle": "Espalda",
    "equipment": "Barra",
    "custom": false, "videoId": "CRpez9nWVH0"},
  {
    "id": "ex-plus-13",
    "name": "Remo en máquina",
    "muscle": "Espalda",
    "equipment": "Máquina",
    "custom": false, "videoId": "n26800-dzho"},
  {
    "id": "ex-plus-14",
    "name": "Jalón con agarre neutro",
    "muscle": "Espalda",
    "equipment": "Polea",
    "custom": false, "videoId": "xvpjyZexgh0"},
  {
    "id": "ex-plus-15",
    "name": "Jalón con brazos rectos",
    "muscle": "Espalda",
    "equipment": "Polea",
    "custom": false, "videoId": "jyR9lOMvQAY"},
  {
    "id": "ex-plus-16",
    "name": "Dominadas asistidas",
    "muscle": "Espalda",
    "equipment": "Máquina",
    "custom": false, "videoId": "QQr-J_r9TAA"},
  {
    "id": "ex-plus-17",
    "name": "Remo invertido",
    "muscle": "Espalda",
    "equipment": "Peso corporal",
    "custom": false, "videoId": "ytFnYaoIkSg"},
  {
    "id": "ex-plus-18",
    "name": "Remo en polea a una mano",
    "muscle": "Espalda",
    "equipment": "Polea",
    "custom": false, "videoId": "p4ktYrGfLjg"},
  {
    "id": "ex-plus-19",
    "name": "Encogimientos con mancuernas",
    "muscle": "Espalda",
    "equipment": "Mancuernas",
    "custom": false, "videoId": "RwX1K9Qn4Uk"},
  {
    "id": "ex-plus-20",
    "name": "Extensión lumbar en banco",
    "muscle": "Espalda",
    "equipment": "Peso corporal",
    "custom": false, "videoId": "asT832rmfUo"},
  {
    "id": "ex-plus-21",
    "name": "Press Arnold",
    "muscle": "Hombros",
    "equipment": "Mancuernas",
    "custom": false, "videoId": "ris9tKqMwgU"},
  {
    "id": "ex-plus-22",
    "name": "Press landmine",
    "muscle": "Hombros",
    "equipment": "Barra",
    "custom": false, "videoId": "sjTytMaBsdQ"},
  {
    "id": "ex-plus-23",
    "name": "Elevación frontal con disco",
    "muscle": "Hombros",
    "equipment": "Disco",
    "custom": false, "videoId": "JO_vmEhKmIM"},
  {
    "id": "ex-plus-24",
    "name": "Elevación lateral en máquina",
    "muscle": "Hombros",
    "equipment": "Máquina",
    "custom": false, "videoId": "ogrXWfWbajg"},
  {
    "id": "ex-plus-25",
    "name": "Remo al mentón con cable",
    "muscle": "Hombros",
    "equipment": "Polea",
    "custom": false, "videoId": "TOCobIsEPGw"},
  {
    "id": "ex-plus-26",
    "name": "Rotación externa con cable",
    "muscle": "Hombros",
    "equipment": "Polea",
    "custom": false, "videoId": "LpNgc6Vx4iY"},
  {
    "id": "ex-plus-27",
    "name": "Curl inclinado con mancuernas",
    "muscle": "Bíceps",
    "equipment": "Mancuernas",
    "custom": false, "videoId": "b4jOP-spQW8"},
  {
    "id": "ex-plus-28",
    "name": "Curl predicador con mancuernas",
    "muscle": "Bíceps",
    "equipment": "Mancuernas",
    "custom": false, "videoId": "rqfcNmxJQ7k"},
  {
    "id": "ex-plus-29",
    "name": "Curl en polea alta",
    "muscle": "Bíceps",
    "equipment": "Polea",
    "custom": false, "videoId": "kA37E6xoCmE"},
  {
    "id": "ex-plus-30",
    "name": "Curl inverso con barra Z",
    "muscle": "Bíceps",
    "equipment": "Barra",
    "custom": false, "videoId": "kPXvDlFNb3s"},
  {
    "id": "ex-plus-31",
    "name": "Curl concentrado",
    "muscle": "Bíceps",
    "equipment": "Mancuernas",
    "custom": false, "videoId": "ja_JcPxeR2w"},
  {
    "id": "ex-plus-32",
    "name": "Extensión de tríceps tumbado con mancuernas",
    "muscle": "Tríceps",
    "equipment": "Mancuernas",
    "custom": false, "videoId": "1BDGIcMTSXc"},
  {
    "id": "ex-plus-33",
    "name": "Press francés sentado",
    "muscle": "Tríceps",
    "equipment": "Mancuernas",
    "custom": false, "videoId": "tpAWX6mmyOE"},
  {
    "id": "ex-plus-34",
    "name": "Extensión de tríceps unilateral en polea",
    "muscle": "Tríceps",
    "equipment": "Polea",
    "custom": false, "videoId": "Ck4cxILkgzw"},
  {
    "id": "ex-plus-35",
    "name": "Press de banca con agarre cerrado",
    "muscle": "Tríceps",
    "equipment": "Barra",
    "custom": false, "videoId": "u-iaRAN7CZI"},
  {
    "id": "ex-plus-36",
    "name": "Fondos en banco",
    "muscle": "Tríceps",
    "equipment": "Peso corporal",
    "custom": false, "videoId": "lPXJMzFXFvc"},
  {
    "id": "ex-plus-37",
    "name": "Sentadilla frontal",
    "muscle": "Cuádriceps",
    "equipment": "Barra",
    "custom": false, "videoId": "wyDbagKS7Rg"},
  {
    "id": "ex-plus-38",
    "name": "Sentadilla goblet",
    "muscle": "Cuádriceps",
    "equipment": "Mancuernas",
    "custom": false, "videoId": "hFD8CIQM3GU"},
  {
    "id": "ex-plus-39",
    "name": "Hack squat",
    "muscle": "Cuádriceps",
    "equipment": "Máquina",
    "custom": false, "videoId": "u_1a0nWG7vQ"},
  {
    "id": "ex-plus-40",
    "name": "Extensión de rodilla unilateral",
    "muscle": "Cuádriceps",
    "equipment": "Máquina",
    "custom": false, "videoId": "K51A6uyyBXs"},
  {
    "id": "ex-plus-41",
    "name": "Step-up con mancuernas",
    "muscle": "Cuádriceps",
    "equipment": "Mancuernas",
    "custom": false, "videoId": "x0cFKaepMXo"},
  {
    "id": "ex-plus-42",
    "name": "Sentadilla búlgara",
    "muscle": "Cuádriceps",
    "equipment": "Mancuernas",
    "custom": false, "videoId": "yewlXtRs3K4"},
  {
    "id": "ex-plus-43",
    "name": "Peso muerto con piernas rígidas",
    "muscle": "Isquios",
    "equipment": "Barra",
    "custom": false, "videoId": "ie3SeV1kpCA"},
  {
    "id": "ex-plus-44",
    "name": "Curl femoral sentado",
    "muscle": "Isquios",
    "equipment": "Máquina",
    "custom": false, "videoId": "tAU0JsrBjR8"},
  {
    "id": "ex-plus-45",
    "name": "Curl femoral unilateral",
    "muscle": "Isquios",
    "equipment": "Máquina",
    "custom": false, "videoId": "YWJbCHmVdkA"},
  {
    "id": "ex-plus-46",
    "name": "Buenos días con barra",
    "muscle": "Isquios",
    "equipment": "Barra",
    "custom": false, "videoId": "nWyx81AfTos"},
  {
    "id": "ex-plus-47",
    "name": "Nordic curl asistido",
    "muscle": "Isquios",
    "equipment": "Peso corporal",
    "custom": false, "videoId": "mYfTCoOoX74"},
  {
    "id": "ex-plus-48",
    "name": "Puente de glúteos",
    "muscle": "Glúteos",
    "equipment": "Peso corporal",
    "custom": false, "videoId": "jR2IlIKIG2k"},
  {
    "id": "ex-plus-49",
    "name": "Patada de glúteo en polea",
    "muscle": "Glúteos",
    "equipment": "Polea",
    "custom": false, "videoId": "l4zReIOfPCQ"},
  {
    "id": "ex-plus-50",
    "name": "Abducción de cadera en máquina",
    "muscle": "Glúteos",
    "equipment": "Máquina",
    "custom": false, "videoId": "2sTa7bMMRAc"},
  {
    "id": "ex-plus-51",
    "name": "Peso muerto sumo",
    "muscle": "Glúteos",
    "equipment": "Barra",
    "custom": false, "videoId": "TrNEnQ5XCBE"},
  {
    "id": "ex-plus-52",
    "name": "Pull-through en polea",
    "muscle": "Glúteos",
    "equipment": "Polea",
    "custom": false, "videoId": "jIOy8C-ONKg"},
  {
    "id": "ex-plus-53",
    "name": "Elevación de gemelos sentado",
    "muscle": "Gemelos",
    "equipment": "Máquina",
    "custom": false, "videoId": "pz66Bw6HJ4s"},
  {
    "id": "ex-plus-54",
    "name": "Elevación de gemelos en prensa",
    "muscle": "Gemelos",
    "equipment": "Máquina",
    "custom": false, "videoId": "wJCp4JcRI6w"},
  {
    "id": "ex-plus-55",
    "name": "Elevación de gemelo a una pierna",
    "muscle": "Gemelos",
    "equipment": "Peso corporal",
    "custom": false, "videoId": "tASTpt61gXI"},
  {
    "id": "ex-plus-56",
    "name": "Pallof press",
    "muscle": "Core",
    "equipment": "Polea",
    "custom": false, "videoId": "xeFp4MXad98"},
  {
    "id": "ex-plus-57",
    "name": "Plancha lateral",
    "muscle": "Core",
    "equipment": "Peso corporal",
    "custom": false, "videoId": "HwDVaR-peOY"},
  {
    "id": "ex-plus-58",
    "name": "Dead bug",
    "muscle": "Core",
    "equipment": "Peso corporal",
    "custom": false, "videoId": "HNKA5ThwoPQ"},
  {
    "id": "ex-plus-59",
    "name": "Crunch bicicleta",
    "muscle": "Core",
    "equipment": "Peso corporal",
    "custom": false, "videoId": "Od37Lu9sEnQ"},
  {
    "id": "ex-plus-60",
    "name": "Woodchop en polea",
    "muscle": "Core",
    "equipment": "Polea",
    "custom": false, "videoId": "wrCR50lT_CY"}
];

  return {
    MUSCLE_GROUPS,
    INITIAL_EXERCISES: INITIAL_EXERCISES.concat(EXTRA_EXERCISES),
    INITIAL_ROUTINES
  };
})();
