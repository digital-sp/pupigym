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
    { id: 'ex-press-banca', name: 'Press banca con barra', muscle: 'Pecho', equipment: 'Barra', custom: false},
    { id: 'ex-press-inclinado-manc', name: 'Press inclinado con mancuernas', muscle: 'Pecho', equipment: 'Mancuernas', custom: false},
    { id: 'ex-peck-deck', name: 'Aperturas en máquina (Peck Deck)', muscle: 'Pecho', equipment: 'Máquina', custom: false},
    { id: 'ex-fondos-pecho', name: 'Fondos en paralelas', muscle: 'Pecho', equipment: 'Peso corporal', custom: false},
    { id: 'ex-press-pecho-maq', name: 'Press de pecho en máquina', muscle: 'Pecho', equipment: 'Máquina', custom: false},
    { id: 'ex-cruce-poleas', name: 'Cruce de poleas', muscle: 'Pecho', equipment: 'Polea', custom: false},

    // Espalda (6)
    { id: 'ex-jalon-pecho', name: 'Jalón al pecho en polea', muscle: 'Espalda', equipment: 'Polea', custom: false},
    { id: 'ex-remo-barra', name: 'Remo con barra', muscle: 'Espalda', equipment: 'Barra', custom: false},
    { id: 'ex-remo-gironda', name: 'Remo en polea baja (Gironda)', muscle: 'Espalda', equipment: 'Polea', custom: false},
    { id: 'ex-dominadas', name: 'Dominadas', muscle: 'Espalda', equipment: 'Peso corporal', custom: false},
    { id: 'ex-remo-mancuerna', name: 'Remo unilateral con mancuerna', muscle: 'Espalda', equipment: 'Mancuernas', custom: false},
    { id: 'ex-pullover-polea', name: 'Pull-over en polea alta', muscle: 'Espalda', equipment: 'Polea', custom: false},

    // Pierna (8)
    { id: 'ex-sentadilla-barra', name: 'Sentadilla con barra', muscle: 'Pierna', equipment: 'Barra', custom: false},
    { id: 'ex-prensa-piernas', name: 'Prensa de piernas', muscle: 'Pierna', equipment: 'Máquina', custom: false},
    { id: 'ex-peso-muerto-rumano', name: 'Peso muerto rumano', muscle: 'Pierna', equipment: 'Barra', custom: false},
    { id: 'ex-ext-cuadriceps', name: 'Extensión de cuádriceps', muscle: 'Pierna', equipment: 'Máquina', custom: false},
    { id: 'ex-curl-femoral', name: 'Curl femoral tumbado', muscle: 'Pierna', equipment: 'Máquina', custom: false},
    { id: 'ex-zancadas', name: 'Zancadas con mancuernas', muscle: 'Pierna', equipment: 'Mancuernas', custom: false},
    { id: 'ex-hip-thrust', name: 'Hip Thrust con barra', muscle: 'Pierna', equipment: 'Barra', custom: false},
    { id: 'ex-gemelos-pie', name: 'Elevación de talones de pie (Gemelos)', muscle: 'Pierna', equipment: 'Máquina', custom: false},

    // Hombro (6)
    { id: 'ex-press-militar', name: 'Press militar con barra', muscle: 'Hombro', equipment: 'Barra', custom: false},
    { id: 'ex-press-hombro-manc', name: 'Press de hombro con mancuernas', muscle: 'Hombro', equipment: 'Mancuernas', custom: false},
    { id: 'ex-elev-laterales-manc', name: 'Elevaciones laterales con mancuernas', muscle: 'Hombro', equipment: 'Mancuernas', custom: false},
    { id: 'ex-elev-laterales-polea', name: 'Elevaciones laterales en polea', muscle: 'Hombro', equipment: 'Polea', custom: false},
    { id: 'ex-pajaros-maquina', name: 'Pájaros en máquina (Deltoide posterior)', muscle: 'Hombro', equipment: 'Máquina', custom: false},
    { id: 'ex-face-pull', name: 'Face Pull en polea', muscle: 'Hombro', equipment: 'Polea', custom: false},

    // Bíceps (5)
    { id: 'ex-curl-barra-z', name: 'Curl de bíceps con barra Z', muscle: 'Bíceps', equipment: 'Barra', custom: false},
    { id: 'ex-curl-alterno-manc', name: 'Curl alterno con mancuernas', muscle: 'Bíceps', equipment: 'Mancuernas', custom: false},
    { id: 'ex-curl-martillo', name: 'Curl martillo con mancuernas', muscle: 'Bíceps', equipment: 'Mancuernas', custom: false},
    { id: 'ex-curl-scott', name: 'Curl en banco Scott (Predicador)', muscle: 'Bíceps', equipment: 'Barra', custom: false},
    { id: 'ex-curl-polea', name: 'Curl de bíceps en polea baja', muscle: 'Bíceps', equipment: 'Polea', custom: false},

    // Tríceps (5)
    { id: 'ex-triceps-cuerda', name: 'Extensión de tríceps en polea con cuerda', muscle: 'Tríceps', equipment: 'Polea', custom: false},
    { id: 'ex-press-frances', name: 'Press francés con barra Z', muscle: 'Tríceps', equipment: 'Barra', custom: false},
    { id: 'ex-fondos-triceps', name: 'Fondos de tríceps en máquina', muscle: 'Tríceps', equipment: 'Máquina', custom: false},
    { id: 'ex-ext-cabeza-manc', name: 'Extensión sobre cabeza con mancuerna', muscle: 'Tríceps', equipment: 'Mancuernas', custom: false},
    { id: 'ex-patada-polea', name: 'Patada de tríceps en polea', muscle: 'Tríceps', equipment: 'Polea', custom: false},

    // Core (4)
    { id: 'ex-crunch-polea', name: 'Crunch en polea alta', muscle: 'Core', equipment: 'Polea', custom: false},
    { id: 'ex-elev-piernas', name: 'Elevación de piernas colgado', muscle: 'Core', equipment: 'Peso corporal', custom: false},
    { id: 'ex-plancha', name: 'Plancha abdominal', muscle: 'Core', equipment: 'Peso corporal', custom: false},
    { id: 'ex-rueda-ab', name: 'Rueda abdominal (Ab Wheel)', muscle: 'Core', equipment: 'Peso corporal', custom: false}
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
    "custom": false},
  {
    "id": "ex-plus-02",
    "name": "Press declinado con barra",
    "muscle": "Pecho",
    "equipment": "Barra",
    "custom": false},
  {
    "id": "ex-plus-03",
    "name": "Press declinado con mancuernas",
    "muscle": "Pecho",
    "equipment": "Mancuernas",
    "custom": false},
  {
    "id": "ex-plus-04",
    "name": "Press en máquina convergente",
    "muscle": "Pecho",
    "equipment": "Máquina",
    "custom": false},
  {
    "id": "ex-plus-05",
    "name": "Press con agarre cerrado",
    "muscle": "Pecho",
    "equipment": "Barra",
    "custom": false},
  {
    "id": "ex-plus-06",
    "name": "Flexiones inclinadas",
    "muscle": "Pecho",
    "equipment": "Peso corporal",
    "custom": false},
  {
    "id": "ex-plus-07",
    "name": "Flexiones declinadas",
    "muscle": "Pecho",
    "equipment": "Peso corporal",
    "custom": false},
  {
    "id": "ex-plus-08",
    "name": "Aperturas con mancuernas",
    "muscle": "Pecho",
    "equipment": "Mancuernas",
    "custom": false},
  {
    "id": "ex-plus-09",
    "name": "Cruce de poleas de abajo arriba",
    "muscle": "Pecho",
    "equipment": "Polea",
    "custom": false},
  {
    "id": "ex-plus-10",
    "name": "Cruce de poleas de arriba abajo",
    "muscle": "Pecho",
    "equipment": "Polea",
    "custom": false},
  {
    "id": "ex-plus-11",
    "name": "Remo con pecho apoyado",
    "muscle": "Espalda",
    "equipment": "Máquina",
    "custom": false},
  {
    "id": "ex-plus-12",
    "name": "Remo en T",
    "muscle": "Espalda",
    "equipment": "Barra",
    "custom": false},
  {
    "id": "ex-plus-13",
    "name": "Remo en máquina",
    "muscle": "Espalda",
    "equipment": "Máquina",
    "custom": false},
  {
    "id": "ex-plus-14",
    "name": "Jalón con agarre neutro",
    "muscle": "Espalda",
    "equipment": "Polea",
    "custom": false},
  {
    "id": "ex-plus-15",
    "name": "Jalón con brazos rectos",
    "muscle": "Espalda",
    "equipment": "Polea",
    "custom": false},
  {
    "id": "ex-plus-16",
    "name": "Dominadas asistidas",
    "muscle": "Espalda",
    "equipment": "Máquina",
    "custom": false},
  {
    "id": "ex-plus-17",
    "name": "Remo invertido",
    "muscle": "Espalda",
    "equipment": "Peso corporal",
    "custom": false},
  {
    "id": "ex-plus-18",
    "name": "Remo en polea a una mano",
    "muscle": "Espalda",
    "equipment": "Polea",
    "custom": false},
  {
    "id": "ex-plus-19",
    "name": "Encogimientos con mancuernas",
    "muscle": "Espalda",
    "equipment": "Mancuernas",
    "custom": false},
  {
    "id": "ex-plus-20",
    "name": "Extensión lumbar en banco",
    "muscle": "Espalda",
    "equipment": "Peso corporal",
    "custom": false},
  {
    "id": "ex-plus-21",
    "name": "Press Arnold",
    "muscle": "Hombros",
    "equipment": "Mancuernas",
    "custom": false},
  {
    "id": "ex-plus-22",
    "name": "Press landmine",
    "muscle": "Hombros",
    "equipment": "Barra",
    "custom": false},
  {
    "id": "ex-plus-23",
    "name": "Elevación frontal con disco",
    "muscle": "Hombros",
    "equipment": "Disco",
    "custom": false},
  {
    "id": "ex-plus-24",
    "name": "Elevación lateral en máquina",
    "muscle": "Hombros",
    "equipment": "Máquina",
    "custom": false},
  {
    "id": "ex-plus-25",
    "name": "Remo al mentón con cable",
    "muscle": "Hombros",
    "equipment": "Polea",
    "custom": false},
  {
    "id": "ex-plus-26",
    "name": "Rotación externa con cable",
    "muscle": "Hombros",
    "equipment": "Polea",
    "custom": false},
  {
    "id": "ex-plus-27",
    "name": "Curl inclinado con mancuernas",
    "muscle": "Bíceps",
    "equipment": "Mancuernas",
    "custom": false},
  {
    "id": "ex-plus-28",
    "name": "Curl predicador con mancuernas",
    "muscle": "Bíceps",
    "equipment": "Mancuernas",
    "custom": false},
  {
    "id": "ex-plus-29",
    "name": "Curl en polea alta",
    "muscle": "Bíceps",
    "equipment": "Polea",
    "custom": false},
  {
    "id": "ex-plus-30",
    "name": "Curl inverso con barra Z",
    "muscle": "Bíceps",
    "equipment": "Barra",
    "custom": false},
  {
    "id": "ex-plus-31",
    "name": "Curl concentrado",
    "muscle": "Bíceps",
    "equipment": "Mancuernas",
    "custom": false},
  {
    "id": "ex-plus-32",
    "name": "Extensión de tríceps tumbado con mancuernas",
    "muscle": "Tríceps",
    "equipment": "Mancuernas",
    "custom": false},
  {
    "id": "ex-plus-33",
    "name": "Press francés sentado",
    "muscle": "Tríceps",
    "equipment": "Mancuernas",
    "custom": false},
  {
    "id": "ex-plus-34",
    "name": "Extensión de tríceps unilateral en polea",
    "muscle": "Tríceps",
    "equipment": "Polea",
    "custom": false},
  {
    "id": "ex-plus-35",
    "name": "Press de banca con agarre cerrado",
    "muscle": "Tríceps",
    "equipment": "Barra",
    "custom": false},
  {
    "id": "ex-plus-36",
    "name": "Fondos en banco",
    "muscle": "Tríceps",
    "equipment": "Peso corporal",
    "custom": false},
  {
    "id": "ex-plus-37",
    "name": "Sentadilla frontal",
    "muscle": "Cuádriceps",
    "equipment": "Barra",
    "custom": false},
  {
    "id": "ex-plus-38",
    "name": "Sentadilla goblet",
    "muscle": "Cuádriceps",
    "equipment": "Mancuernas",
    "custom": false},
  {
    "id": "ex-plus-39",
    "name": "Hack squat",
    "muscle": "Cuádriceps",
    "equipment": "Máquina",
    "custom": false},
  {
    "id": "ex-plus-40",
    "name": "Extensión de rodilla unilateral",
    "muscle": "Cuádriceps",
    "equipment": "Máquina",
    "custom": false},
  {
    "id": "ex-plus-41",
    "name": "Step-up con mancuernas",
    "muscle": "Cuádriceps",
    "equipment": "Mancuernas",
    "custom": false},
  {
    "id": "ex-plus-42",
    "name": "Sentadilla búlgara",
    "muscle": "Cuádriceps",
    "equipment": "Mancuernas",
    "custom": false},
  {
    "id": "ex-plus-43",
    "name": "Peso muerto con piernas rígidas",
    "muscle": "Isquios",
    "equipment": "Barra",
    "custom": false},
  {
    "id": "ex-plus-44",
    "name": "Curl femoral sentado",
    "muscle": "Isquios",
    "equipment": "Máquina",
    "custom": false},
  {
    "id": "ex-plus-45",
    "name": "Curl femoral unilateral",
    "muscle": "Isquios",
    "equipment": "Máquina",
    "custom": false},
  {
    "id": "ex-plus-46",
    "name": "Buenos días con barra",
    "muscle": "Isquios",
    "equipment": "Barra",
    "custom": false},
  {
    "id": "ex-plus-47",
    "name": "Nordic curl asistido",
    "muscle": "Isquios",
    "equipment": "Peso corporal",
    "custom": false},
  {
    "id": "ex-plus-48",
    "name": "Puente de glúteos",
    "muscle": "Glúteos",
    "equipment": "Peso corporal",
    "custom": false},
  {
    "id": "ex-plus-49",
    "name": "Patada de glúteo en polea",
    "muscle": "Glúteos",
    "equipment": "Polea",
    "custom": false},
  {
    "id": "ex-plus-50",
    "name": "Abducción de cadera en máquina",
    "muscle": "Glúteos",
    "equipment": "Máquina",
    "custom": false},
  {
    "id": "ex-plus-51",
    "name": "Peso muerto sumo",
    "muscle": "Glúteos",
    "equipment": "Barra",
    "custom": false},
  {
    "id": "ex-plus-52",
    "name": "Pull-through en polea",
    "muscle": "Glúteos",
    "equipment": "Polea",
    "custom": false},
  {
    "id": "ex-plus-53",
    "name": "Elevación de gemelos sentado",
    "muscle": "Gemelos",
    "equipment": "Máquina",
    "custom": false},
  {
    "id": "ex-plus-54",
    "name": "Elevación de gemelos en prensa",
    "muscle": "Gemelos",
    "equipment": "Máquina",
    "custom": false},
  {
    "id": "ex-plus-55",
    "name": "Elevación de gemelo a una pierna",
    "muscle": "Gemelos",
    "equipment": "Peso corporal",
    "custom": false},
  {
    "id": "ex-plus-56",
    "name": "Pallof press",
    "muscle": "Core",
    "equipment": "Polea",
    "custom": false},
  {
    "id": "ex-plus-57",
    "name": "Plancha lateral",
    "muscle": "Core",
    "equipment": "Peso corporal",
    "custom": false},
  {
    "id": "ex-plus-58",
    "name": "Dead bug",
    "muscle": "Core",
    "equipment": "Peso corporal",
    "custom": false},
  {
    "id": "ex-plus-59",
    "name": "Crunch bicicleta",
    "muscle": "Core",
    "equipment": "Peso corporal",
    "custom": false},
  {
    "id": "ex-plus-60",
    "name": "Woodchop en polea",
    "muscle": "Core",
    "equipment": "Polea",
    "custom": false}
];

  return {
    MUSCLE_GROUPS,
    INITIAL_EXERCISES: INITIAL_EXERCISES.concat(EXTRA_EXERCISES),
    INITIAL_ROUTINES
  };
})();
