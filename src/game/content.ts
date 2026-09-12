import type {
  Atmosfera,
  BuildingId,
  Dificultad,
  Estado,
  GovForm,
  Knowledge,
  NameFamily,
  NameOrigin,
  PlanetTipo,
  Rasgo,
  ResourceId,
  SuperTipo,
  TechId,
} from "./types";

export const TIPOS: PlanetTipo[] = [
  "Oceanico",
  "Desertico",
  "Helado",
  "Volcanico",
  "Selvatico",
  "Gaseoso",
  "Cristalino",
];

export const RASGOS: Rasgo[] = [
  "colectivista",
  "individualista",
  "pacifista",
  "militarista",
  "artistica",
  "cientifica",
  "mistica",
  "comerciante",
  "nomada",
  "cibernetica",
  "democratica",
];

export const STAR_TYPES = [
  "Enana Amarilla",
  "Gigante Roja",
  "Enana Blanca",
  "Pulsar",
  "Supergigante Azul",
] as const;

export const STAR_COLOR: Record<string, string> = {
  "Enana Amarilla": "#ffe9a8",
  "Gigante Roja": "#ff7a4a",
  "Enana Blanca": "#e8f4ff",
  Pulsar: "#7ecbff",
  "Supergigante Azul": "#6aa8ff",
};

export const BIOMAS: Record<PlanetTipo, string[]> = {
  Oceanico: [
    "Arrecifes de cristal",
    "Archipielagos bioluminiscentes",
    "Abismos resonantes",
    "Mares de niebla",
    "Atolones de basalto",
    "Corrientes de plata",
  ],
  Desertico: [
    "Dunas de silicio",
    "Canones de fuego",
    "Oasis subterraneos",
    "Mesetas de sal",
    "Erg de vidrio",
    "Cauces secos de un mar antiguo",
  ],
  Helado: [
    "Glaciares eternos",
    "Tundras de metano",
    "Lagos criogenicos",
    "Seracs de diamante",
    "Noche polar perpetua",
    "Fisuras de hielo negro",
  ],
  Volcanico: [
    "Mares de lava",
    "Columnas de obsidiana",
    "Nubes de azufre",
    "Calderas dormidas",
    "Rift de magma",
    "Cenizas que nunca caen",
  ],
  Selvatico: [
    "Junglas bioluminiscentes",
    "Bosques de hongos gigantes",
    "Arboles-mundo",
    "Canopy de esporas",
    "Rios de clorofila",
    "Raices que cantan",
  ],
  Gaseoso: [
    "Bandas de tormenta",
    "Nucleo de diamante liquido",
    "Auroras perpetuas",
    "Ojo ciclonico",
    "Ciudades flotantes en ruinas",
    "Corrientes de hidrogeno",
  ],
  Cristalino: [
    "Bosques de cuarzo",
    "Cavernas resonantes",
    "Praderas de geoda",
    "Espejos tectonicos",
    "Catedrales de prisma",
    "Venas de datos vivos",
  ],
};

export const RESOURCE_META: Record<
  ResourceId,
  { nombre: string; funcion: string; tone: "gold" | "cyan" | "green" | "red" }
> = {
  energia: { nombre: "Energia", funcion: "Acelera investigacion y alimenta astilleros.", tone: "gold" },
  minerales: { nombre: "Minerales", funcion: "Abastece minas, murallas y naves.", tone: "gold" },
  alimentos: { nombre: "Alimentos", funcion: "Sostiene lealtad y colonias.", tone: "green" },
  combustible: { nombre: "Combustible", funcion: "Abre rutas: explorar y viajar cuesta menos.", tone: "cyan" },
  biologicos: { nombre: "Biomateriales", funcion: "Mitiga epidemias y sube felicidad.", tone: "green" },
  exoticos: { nombre: "Exoticos", funcion: "Desbloquea tecnologias de frontera.", tone: "cyan" },
  conocimiento: { nombre: "Conocimiento", funcion: "Produce ciencia al estudiar el mundo.", tone: "cyan" },
  artefactos: { nombre: "Artefactos", funcion: "Fragmentos de una era anterior. Abren el misterio.", tone: "gold" },
};

export const RESOURCE_BY_TYPE: Record<PlanetTipo, { primario: ResourceId[]; secundario: ResourceId[]; oculto: ResourceId[] }> =
  {
    Oceanico: {
      primario: ["alimentos", "energia"],
      secundario: ["biologicos", "combustible"],
      oculto: ["conocimiento", "exoticos"],
    },
    Desertico: {
      primario: ["minerales", "energia"],
      secundario: ["combustible", "exoticos"],
      oculto: ["artefactos", "conocimiento"],
    },
    Helado: {
      primario: ["combustible", "alimentos"],
      secundario: ["energia", "minerales"],
      oculto: ["exoticos", "artefactos"],
    },
    Volcanico: {
      primario: ["minerales", "energia"],
      secundario: ["exoticos", "combustible"],
      oculto: ["artefactos", "conocimiento"],
    },
    Selvatico: {
      primario: ["alimentos", "biologicos"],
      secundario: ["energia", "conocimiento"],
      oculto: ["exoticos", "artefactos"],
    },
    Gaseoso: {
      primario: ["combustible", "energia"],
      secundario: ["exoticos", "minerales"],
      oculto: ["artefactos", "conocimiento"],
    },
    Cristalino: {
      primario: ["conocimiento", "exoticos"],
      secundario: ["energia", "minerales"],
      oculto: ["artefactos", "biologicos"],
    },
  };

export const RECURSO_FLAVOR: Record<ResourceId, string[]> = {
  energia: ["Vetas geotermicas", "Mareas energeticas", "Pozos de fusion natural", "Relampagos de cristal"],
  minerales: ["Hierro denso", "Silicio puro", "Vetas de titanio", "Obsidiana estructural"],
  alimentos: ["Plancton lumínico", "Cosechas de oasis", "Krill de metano", "Frutos de dosel"],
  combustible: ["Helio-3", "Hidrogeno metalico", "Metano puro", "Deuterio polar"],
  biologicos: ["Biomasa rara", "Esporas medicinales", "Simbiontes marinos", "Micelio conductor"],
  exoticos: ["Silicio cuantico", "Antimateria residual", "Prismas energeticos", "Materia extraña"],
  conocimiento: ["Cristales de datos", "Archivos orbitales", "Ecos mnemónicos", "Mapas estelares nativos"],
  artefactos: ["Relicarios pre-velo", "Nodos de una mente muerta", "Sellos de una era anterior", "Llaves de umbral"],
};

export const ATMOS_BY_TYPE: Record<PlanetTipo, Atmosfera[]> = {
  Oceanico: ["respirable", "densa", "tenue"],
  Desertico: ["tenue", "respirable", "toxica"],
  Helado: ["helada", "tenue", "ninguna"],
  Volcanico: ["toxica", "corrosiva", "densa"],
  Selvatico: ["respirable", "densa"],
  Gaseoso: ["densa", "metalica", "corrosiva"],
  Cristalino: ["tenue", "ninguna", "respirable"],
};

export const NOMBRES_SUPER: Record<Exclude<SuperTipo, "">, string> = {
  fortaleza: "MUNDO FORTALEZA",
  mente: "MUNDO MENTE",
  fabrica: "MUNDO FABRICA",
  sagrado: "MUNDO SAGRADO",
  antiguo: "MUNDO ANTIGUO",
  nexo: "MUNDO NEXO",
  tumba: "MUNDO TUMBA",
};

export const SUPER_BLURB: Record<Exclude<SuperTipo, "">, string> = {
  fortaleza: "Ciudadela orbital. Satelites de defensa. Conquistarlo enciende a las sociedades militaristas.",
  mente: "Consciencia planetaria. Distorsiona sensores y puede alterar lealtades vecinas.",
  fabrica: "Forja de mundos. Produce flotas y convierte el sistema en un hub industrial.",
  sagrado: "Santuario galactico. Destruirlo desata una coalicion. Respetarlo da influencia.",
  antiguo: "Civilizacion anterior al universo. Informacion incompleta. Tecnologia imposible.",
  nexo: "Cruce de rutas. Comercio enorme si se protege; piratas si se abandona.",
  tumba: "Mundo muerto con ecos. Estudiarlo revela artefactos... o despierta algo.",
};

export const TECHS: { id: TechId; nombre: string; desc: string; costo: number }[] = [
  { id: "propulsion", nombre: "Propulsion Cuantica", desc: "Flota x1.5 en combate. Viajar no gasta acciones. Explorar -15%.", costo: 2000 },
  { id: "ia_tactica", nombre: "IA Tactica", desc: "Soldados rinden el doble. Mundos ciberneticos respetan mas al Imperio.", costo: 3000 },
  { id: "escudos", nombre: "Escudos Resonantes", desc: "−35% perdidas de naves y mejor defensa ante asedios.", costo: 2500 },
  { id: "nanobots", nombre: "Nanobots Medicos", desc: "−50% bajas. Epidemias y sabotajes biologicos se atenuan.", costo: 3500 },
  { id: "economia", nombre: "Red Comercial", desc: "Ingresos x1.5. Mercados y nexos rinden mas.", costo: 4000 },
  { id: "sensores", nombre: "Red de Sensores", desc: "Al viajar, un planeta del sistema se estudia solo. Explorar revela mas.", costo: 2200 },
  { id: "xenolinguistica", nombre: "Xenolinguistica", desc: "Los nombres nativos aparecen antes. Diplomacia +memoria.", costo: 1800 },
];

export const BUILDINGS: {
  id: BuildingId;
  nombre: string;
  efecto: string;
  costo: number;
  unique: boolean;
}[] = [
  { id: "mina", nombre: "Mina Imperial", efecto: "+500 rec por turno. Mas en mundos minerales o volcanicos.", costo: 800, unique: false },
  { id: "cuartel", nombre: "Cuartel", efecto: "+2.000 soldados por turno. Mas en selvas y fortaleza.", costo: 1000, unique: true },
  { id: "astillero", nombre: "Astillero Planetario", efecto: "+1 nave por turno. Fabricas y gaseosos rinden extra.", costo: 1500, unique: true },
  { id: "centro_control", nombre: "Centro de Control", efecto: "Frena rebeliones y reconquistas. +estabilidad.", costo: 1200, unique: true },
  { id: "academia", nombre: "Academia Cientifica", efecto: "−20% costo de tecnologias. Produce ciencia.", costo: 2000, unique: true },
  { id: "muralla", nombre: "Muralla Orbital", efecto: "+40% defensa ante ataques y asedios.", costo: 1300, unique: true },
  { id: "mercado", nombre: "Mercado Estelar", efecto: "+tributo y +influencia. Especializa el mundo como hub.", costo: 1400, unique: true },
  { id: "templo", nombre: "Santuario Imperial", efecto: "+lealtad y calma cultural. En mundos sagrados, influencia extra.", costo: 1100, unique: true },
  { id: "laboratorio", nombre: "Laboratorio de Campo", efecto: "Produce ciencia y puede revelar el recurso oculto.", costo: 1600, unique: true },
  { id: "baliza", nombre: "Baliza de Cartografia", efecto: "Explorar cuesta menos. Sube el conocimiento del sistema.", costo: 900, unique: true },
];

export const LOGROS: { id: string; nombre: string; desc: string }[] = [
  { id: "primer_contacto", nombre: "Primer Contacto", desc: "Firma una alianza." },
  { id: "destructor", nombre: "Destructor de Mundos", desc: "Aniquila un planeta." },
  { id: "legion", nombre: "Legion Infinita", desc: "Reune 100.000 soldados." },
  { id: "explorador", nombre: "Explorador Estelar", desc: "Cartografia 3 sistemas." },
  { id: "senor", nombre: "Senor de Sistemas", desc: "Controla 5 mundos." },
  { id: "conquistador", nombre: "Conquistador", desc: "Controla 10 mundos." },
  { id: "emperador", nombre: "Emperador Galactico", desc: "Controla 15 mundos." },
  { id: "tecnoc", nombre: "Tecnocracia", desc: "Investiga 5 tecnologias." },
  { id: "pacifista", nombre: "Emperador Pacifista", desc: "5 aliados sin destruir ningun mundo." },
  { id: "constructor", nombre: "Arquitecto Imperial", desc: "Construye 8 edificios." },
  { id: "velo", nombre: "El Velo", desc: "Sigue la senal del borde del universo." },
  { id: "colonizador", nombre: "Frontera Viva", desc: "Establece 3 colonias." },
  { id: "asedio_roto", nombre: "El Trono Resiste", desc: "Repela un asedio a la capital." },
  { id: "cartografo", nombre: "Cartografo del Vacio", desc: "Estudia 8 mundos." },
  { id: "mercader", nombre: "Ruta Imperial", desc: "Tres mercados activos." },
  { id: "custodio", nombre: "Custodio", desc: "Alia un Mundo Sagrado sin profanarlo." },
  { id: "despertar", nombre: "Ya entendimos", desc: "Reune artefactos del umbral." },
];

export const ESTADO_LABEL: Record<Exclude<Estado, "">, string> = {
  aliado: "ALIADO",
  controlado: "CONTROLADO",
  anexado: "ANEXADO",
  invadido: "INVADIDO",
  civilizado: "CIVILIZADO",
  colonia: "COLONIA",
  destruido: "DESTRUIDO",
};

export const ESTADO_COLOR: Record<Exclude<Estado, "">, string> = {
  aliado: "#7dba7a",
  controlado: "#8a6cff",
  anexado: "#6aa8ff",
  invadido: "#c4843a",
  civilizado: "#4ecdc4",
  colonia: "#d4b45a",
  destruido: "#5a4038",
};

export const KNOWLEDGE_LABEL: Record<Knowledge, string> = {
  desconocido: "DESCONOCIDO",
  detectado: "DETECTADO",
  explorado: "EXPLORADO",
  estudiado: "ESTUDIADO",
  conocido: "CONOCIDO",
};

export const ORIGIN_LABEL: Record<NameOrigin, string> = {
  astronomical: "Catalogo astronomico",
  colonial: "Nomenclatura colonial",
  native: "Nombre nativo",
  religious: "Nombre sacro",
  military: "Designacion militar",
  scientific: "Registro cientifico",
  ancient: "Herencia antigua",
  generated: "Designacion imperial",
  descriptive: "Nombre descriptivo",
  commercial: "Nombre comercial",
  cyber: "Identificador artificial",
};

export const NAVE_OPTS = [
  [1, 50],
  [5, 250],
  [10, 500],
  [50, 2500],
  [100, 5000],
] as const;

export const SOLD_OPTS = [
  [1000, 50],
  [10000, 500],
  [100000, 5000],
  [1000000, 50000],
] as const;

export const TRIBUTO: Record<Exclude<Estado, "" | "destruido">, number> = {
  aliado: 450,
  controlado: 850,
  anexado: 1100,
  invadido: 1300,
  civilizado: 750,
  colonia: 900,
};

export const DIFICULTAD_META: Record<
  Dificultad,
  { nombre: string; blurb: string; rec: number; flota: number; sold: number; acciones: number }
> = {
  pacifista: {
    nombre: "Pacifista",
    blurb: "Mas reserva, IA cauta, 3 acciones. La diplomacia respira.",
    rec: 2400,
    flota: 7,
    sold: 16000,
    acciones: 3,
  },
  equilibrado: {
    nombre: "Equilibrado",
    blurb: "El ritmo imperial. 3 acciones por turno.",
    rec: 1500,
    flota: 5,
    sold: 10000,
    acciones: 3,
  },
  tirano: {
    nombre: "Tirano",
    blurb: "Menos reserva, IA feroz, 2 acciones. El Trono no perdona.",
    rec: 900,
    flota: 4,
    sold: 7000,
    acciones: 2,
  },
};

export const TUTORIAL_STEPS = [
  {
    title: "El sistema",
    body: "Cada esfera es un mundo. Arrastra para orbitar, rueda o pellizca para acercarte. Abajo, la lista de planetas: toca uno para inspeccionarlo. Los nombres cambian cuando lo estudias.",
  },
  {
    title: "Explorar no es poseer",
    body: "Explorar detecta un sistema en el mapa — no lo revela del todo. Viaja hasta el, estudia sus mundos, y recien entonces sabras quien vive alli y que esconde.",
  },
  {
    title: "Acciones",
    body: "Cada turno tienes pips dorados. Diplomacia, invasion, explorar, viajar y estudiar gastan uno. Construir, investigar y reclutar no gastan acciones, solo recursos.",
  },
  {
    title: "Sociedades, no fichas",
    body: "Cada civilizacion recuerda lo que haces. Invadir, ayudar, comerciar o destruir cambia su memoria. Un Mundo Sagrado no se olvida. Un comerciante paga; un militarista respeta la fuerza.",
  },
  {
    title: "Victoria",
    body: "Cinco sendas: conquista (15 mundos), diplomacia (aliados e influencia, sin holocaustos), ciencia, economia (mercados y tesoro) o el misterio del Velo. Avanza el turno para cobrar tributo.",
  },
];

export const GOV_LABEL: Record<GovForm, string> = {
  liga_mercantil: "Liga Mercantil",
  teocracia: "Teocracia",
  junta_militar: "Junta Militar",
  democracia: "Democracia cientifica",
  colectivo: "Colectivo",
  monarquia: "Casa dinastica",
  red_neural: "Red neural",
  consejo_anciano: "Consejo de ancianos",
  corporacion: "Directorio corporativo",
  enjambre: "Enjambre consensuado",
};

export const FAMILY_TO_ORIGIN: Record<NameFamily, NameOrigin> = {
  scientific: "scientific",
  ancient: "ancient",
  colonial: "colonial",
  alien: "native",
  religious: "religious",
  military: "military",
  commercial: "commercial",
  tribal: "native",
  cyber: "cyber",
  inherited: "ancient",
  astronomical: "astronomical",
  descriptive: "descriptive",
};

export const TYPE_FAMILY_BIAS: Record<PlanetTipo, NameFamily[]> = {
  Oceanico: ["tribal", "descriptive", "ancient", "colonial"],
  Desertico: ["tribal", "military", "descriptive", "religious"],
  Helado: ["ancient", "scientific", "descriptive", "alien"],
  Volcanico: ["military", "tribal", "descriptive", "religious"],
  Selvatico: ["tribal", "religious", "descriptive", "ancient"],
  Gaseoso: ["scientific", "astronomical", "cyber", "colonial"],
  Cristalino: ["ancient", "alien", "religious", "cyber"],
};

export const SUPER_FAMILY: Record<Exclude<SuperTipo, "">, NameFamily> = {
  fortaleza: "military",
  mente: "alien",
  fabrica: "cyber",
  sagrado: "religious",
  antiguo: "ancient",
  nexo: "commercial",
  tumba: "inherited",
};
