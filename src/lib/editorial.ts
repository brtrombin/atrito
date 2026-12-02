export const SOURCES = [
  { name: "Sul21", url: "https://sul21.com.br/feed/", region: "rs", kind: "news" },
  { name: "Matinal", url: "https://matinal.substack.com/feed", region: "rs", kind: "news" },
  { name: "G1 RS", url: "https://g1.globo.com/rss/g1/rs/", region: "rs", kind: "news" },
  { name: "Nonada", url: "https://www.nonada.com.br/feed/", region: "rs", kind: "article" },
  { name: "Agência Pública", url: "https://apublica.org/feed/", region: "brazil", kind: "news" },
  { name: "Brasil de Fato", url: "https://www.brasildefato.com.br/feed/", region: "brazil", kind: "news" },
  { name: "Agência Brasil", url: "https://agenciabrasil.ebc.com.br/rss/ultimasnoticias/feed.xml", region: "brazil", kind: "news" },
  { name: "Outras Palavras", url: "https://outraspalavras.net/feed/", region: "brazil", kind: "essay" },
  { name: "Jacobin Brasil", url: "https://jacobin.com.br/feed/", region: "brazil", kind: "essay" },
  { name: "MST", url: "https://mst.org.br/feed/", region: "brazil", kind: "news" },
  { name: "Prensa Latina", url: "https://www.prensalatina.com.br/feed/", region: "latin_america", kind: "news" },
  { name: "TeleSUR", url: "https://www.telesurenglish.net/rss/", region: "latin_america", kind: "news" },
  { name: "Jacobin América Latina", url: "https://jacobinlat.com/feed/", region: "latin_america", kind: "essay" },
  { name: "BBC Mundo", url: "https://feeds.bbci.co.uk/mundo/rss.xml", region: "world", kind: "news" },
  { name: "Guardian World", url: "https://www.theguardian.com/world/rss", region: "world", kind: "news" },
  { name: "Aeon", url: "https://aeon.co/feed.rss", region: "world", kind: "essay" },
  { name: "35mmc", url: "https://www.35mmc.com/feed/", region: "world", kind: "article" },
  { name: "PetaPixel", url: "https://petapixel.com/feed/", region: "world", kind: "article" },
  { name: "Dezeen", url: "https://www.dezeen.com/feed/", region: "world", kind: "article" },
  { name: "Quanta Magazine", url: "https://www.quantamagazine.org/feed/", region: "world", kind: "article" },
  { name: "The Pragmatic Engineer", url: "https://newsletter.pragmaticengineer.com/feed", region: "world", kind: "essay" },
  { name: "The Art of Noticing", url: "https://robwalker.substack.com/feed", region: "world", kind: "essay" },
  { name: "Revista Vida Secreta", url: "https://vidasecreta.substack.com/feed", region: "brazil", kind: "essay" },
  { name: "The Intercept Brasil", url: "https://www.intercept.com.br/feed/", region: "brazil", kind: "news" },
  { name: "Resumen Latinoamericano", url: "https://www.resumenlatinoamericano.org/feed/", region: "latin_america", kind: "news" },
  { name: "BBC News Brasil", url: "https://feeds.bbci.co.uk/portuguese/rss.xml", region: "brazil", kind: "news" },
  { name: "Jornal Relevo", url: "https://jornalrelevo.com/feed/", region: "brazil", kind: "article" },
  { name: "Noahpinion", url: "https://www.noahpinion.blog/feed", region: "world", kind: "essay" },
  { name: "Leandra Poloni", url: "https://leandrapoloni.substack.com/feed", region: "brazil", kind: "essay" }
] as const;

export const CREATORS = [
  "João Carvalho", "Ian Neves", "Jones Manoel", "História Pública", "ICL Notícias",
  "Tese Onze", "Pirulla", "Arthur Miller", "FalaLu!", "Arthur Petry", "Leandra Poloni",
  "Tom Calton", "Japan Camera Hunter", "Sean Tucker", "James Popsys", "Nerdwriter1",
  "Wisecrack", "Veritasium", "Kurzgesagt", "LEMMiNO", "Technology Connections",
  "Jeff Nippard", "KEXP", "Tiny Desk", "Adam Neely", "Drumeo", "James Hoffmann", "Kenji López-Alt"
];

export const CULTURAL_SPACES = [
  "Casa de Cultura Mario Quintana", "Grão Oficina Analógica e Digital",
  "Cinemateca Capitólio", "Fundação Iberê Camargo", "Instituto Ling",
  "MARGS", "MAC RS", "Fundação Vera Chaves Barcellos", "Goethe-Institut",
  "Fundação Ecarta", "Espaço 373", "Ocre Galeria", "Galpão Floresta",
  "Pinacoteca Barão de Santo Ângelo", "Galeria Fabico", "Rádio Agulha",
  "Sgt. Peppers", "Ocidente"
] as const;

export const INDEPENDENT_BRANDS = ["Casa Musgo", "Marges", "Viga Shoes", "Carnan"] as const;
