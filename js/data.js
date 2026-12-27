// Ambientazioni. Per aggiungerne una basta copiare un blocco.
// Le liste sono solo suggerimenti: in ogni campo si può scrivere a mano.
const GENRES = {
  fantasy: {
    label: 'Fantasy',
    stats: ['Forza', 'Destrezza', 'Costituzione', 'Intelligenza', 'Saggezza', 'Carisma'],
    races: ['Umano', 'Elfo', 'Nano', 'Halfling', 'Mezzorco', 'Gnomo', 'Tiefling', 'Draconide'],
    classes: ['Guerriero', 'Mago', 'Ladro', 'Chierico', 'Ranger', 'Bardo', 'Barbaro', 'Paladino', 'Druido', 'Stregone', 'Monaco', 'Warlock'],
    classLabel: 'Classe',
    skills: ['Atletica', 'Acrobazia', 'Furtività', 'Arcano', 'Storia', 'Percezione', 'Sopravvivenza', 'Persuasione', 'Inganno', 'Intimidire', 'Medicina'],
    weapons: ['Spada lunga|1d8', 'Ascia bipenne|1d12', 'Pugnale|1d4', 'Arco lungo|1d8', 'Bastone|1d6', 'Balestra|1d10']
  },
  detective: {
    label: 'Investigativo (moderno)',
    stats: ['Fisico', 'Riflessi', 'Logica', 'Intuito', 'Sangue freddo', 'Carisma'],
    races: null,
    classes: ['Ispettore', 'Investigatore privato', 'Giornalista', 'Medico legale', 'Hacker', 'Profiler', 'Ex militare'],
    classLabel: 'Professione',
    skills: ['Osservazione', 'Interrogatorio', 'Analisi scientifica', 'Pedinamento', 'Informatica', 'Scasso', 'Empatia', 'Guida', 'Ricerca in archivio'],
    weapons: ['Pistola d\'ordinanza|2d6', 'Revolver|2d6', 'Manganello|1d6', 'Coltello|1d4', 'Taser|1d4', 'Pugni|1d3']
  },
  custom: {
    label: 'Personalizzata',
    stats: ['Corpo', 'Mente', 'Spirito'],
    races: [],
    classes: [],
    classLabel: 'Ruolo',
    skills: [],
    weapons: []
  }
};

const EFFECT_TYPES = {
  vantaggio: 'Vantaggio (2d20, tieni il più alto)',
  svantaggio: 'Svantaggio (2d20, tieni il più basso)',
  bonus: 'Bonus o malus fisso (es. 2 o -2)',
  dado: 'Dado extra (es. 1d4)',
  ritira1: 'Ritira gli 1 (una volta)',
  minimo: 'Minimo garantito sul d20 (es. 10)'
};
