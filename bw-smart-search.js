/* ==== BW Smart Search (Dec 18, 2026) ====
   AI-style store search built entirely on the house's own catalogue data —
   no external API, no per-query charge (Dmitri's standing rule: no new
   charges until cash flow). Loaded by index.html and search.html after
   bw-i18n.js; exposes one global, window.BWSmartSearch, and never touches
   product data, the cart, or any buy door.

   What it adds over the Dec 4 Cyrillic matching layer (which stays in
   place and is OR-ed in by the callers as a legacy hit):
   1. Natural-language parsing — filler words ("book about…", "something
      like…", "show me…") are stripped, and a "like <author>" phrase is
      read as an author-similarity request.
   2. Topic / synonym expansion — a curated map from shopper words to the
      shelf they mean: vampires -> Dracula / Carmilla / Stoker / Le Fanu;
      Mars -> the Burroughs Mars books, Edison's Conquest of Mars, Wells;
      detective / Sherlock -> Doyle's Hound; scary + Victorian -> the
      Gothic shelf of the Victorian era; publish / cover / editing ->
      the services shelf; and more below.
   3. Fuzzy author/title matching — a misspelled name still lands
      (Dostoyevsky, Chekov, Shakspeare) via bounded edit distance against
      the title and creator words of every product.
   4. Ranked results — exact title/author hits first, then topic matches,
      then description matches, then fuzzy matches. A query that matches
      nothing scores zero everywhere and returns an empty list, so the
      pages degrade to their ordinary browsing / empty states, never an
      error. */
(function () {
  'use strict';

  function bwSmartNorm(s) {
    return (s || '').toString().toLowerCase().normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[’‘]/g, "'").replace(/[“”]/g, '"')
      .replace(/\s+/g, ' ').trim();
  }
  function bwSmartTokens(s) {
    return bwSmartNorm(s).replace(/[^a-z0-9\u0400-\u04FF' -]+/g, ' ')
      .split(/[\s-]+/).filter(Boolean);
  }
  function bwSmartTitleKey(title) {
    var k = bwSmartNorm(title).replace(/\([^)]*\)/g, ' ');
    k = k.replace(/\s*[—–-]\s*(cover art|book two art|bilingual|audiobook)\b.*$/, '');
    return k.replace(/\s+/g, ' ').trim();
  }

  /* Filler a shopper types around the words that matter. Stripping these
     is what lets "book about Mars" and "something scary" parse at all —
     the old every-token-must-hit rule failed on exactly these words. */
  var BW_SMART_STOPWORDS = {
    'a': 1, 'an': 1, 'the': 1, 'book': 1, 'books': 1, 'novel': 1, 'novels': 1,
    'story': 1, 'stories': 1, 'tale': 1, 'tales': 1, 'work': 1, 'works': 1,
    'edition': 1, 'editions': 1, 'something': 1, 'anything': 1, 'about': 1,
    'like': 1, 'similar': 1, 'show': 1, 'find': 1, 'search': 1, 'looking': 1,
    'look': 1, 'want': 1, 'wants': 1, 'need': 1, 'please': 1, 'give': 1,
    'get': 1, 'got': 1, 'read': 1, 'reading': 1, 'for': 1, 'me': 1, 'my': 1,
    'of': 1, 'in': 1, 'on': 1, 'to': 1, 'and': 1, 'or': 1, 'with': 1, 'by': 1,
    'from': 1, 'that': 1, 'this': 1, 'it': 1, 'is': 1, 'are': 1, 'was': 1,
    'were': 1, 'be': 1, 'have': 1, 'has': 1, 'do': 1, 'does': 1, 'can': 1,
    'could': 1, 'i': 1, 'we': 1, 'you': 1, 'some': 1, 'any': 1, 'good': 1,
    'great': 1, 'best': 1, 'kind': 1, 'type': 1, 'sort': 1, 'really': 1,
    'very': 1, 'much': 1, 'more': 1, 'most': 1, 'other': 1, 'another': 1,
    'into': 1, 'over': 1, 'under': 1, 'out': 1, 'up': 1, 'if': 1, 'so': 1,
    'as': 1, 'at': 1, 'im': 1, 'id': 1, 'lets': 1, 'let': 1, 'us': 1,
    'trip': 1, 'go': 1, 'goes': 1, 'going': 1, 'went': 1
  };

  /* Topic map. triggers: shopper words/phrases. authors/titles: normalised
     creator names and title keys that earn the topic match. terms: words
     looked for anywhere in the product's own text (title, creator,
     description, badge) — most Classics descriptions carry their genre
     line, so "gothic" already sits in the text of the Gothic shelf. */
  var BW_SMART_TOPICS = [
    { id: 'vampire', label: 'Vampires',
      triggers: ['vampire', 'vampires', 'vampiric', 'dracula', 'carmilla', 'bloodsucker', 'bloodsuckers', 'undead'],
      terms: ['dracula', 'carmilla', 'vampire'],
      authors: ['bram stoker', 'joseph sheridan le fanu', 'j sheridan le fanu'],
      titles: ['dracula', 'carmilla', 'dracula — audiobook'] },
    { id: 'gothic-horror', label: 'Gothic & horror',
      triggers: ['gothic', 'horror', 'scary', 'spooky', 'haunted', 'haunting', 'haunt', 'ghost', 'ghosts', 'ghostly', 'monster', 'monsters', 'terror', 'creepy', 'macabre', 'supernatural', 'occult', 'witchcraft', 'demon', 'demons', 'devil', 'frightening', 'chilling', 'dark'],
      terms: ['gothic', 'horror', 'ghost', 'terror', 'haunted'],
      authors: ['bram stoker', 'mary shelley', 'robert louis stevenson', 'joseph sheridan le fanu', 'j sheridan le fanu', 'william hope hodgson', 'arthur machen', 'algernon blackwood', 'm r james', 'henry james', 'gaston leroux', 'oscar wilde', 'ambrose bierce', 'arthur conan doyle'],
      titles: ['frankenstein', 'dracula', 'strange case of dr jekyll and mr hyde', 'carmilla', 'the turn of the screw', 'the picture of dorian gray', 'the phantom of the opera', 'the great god pan', 'ghost stories of an antiquary', 'the willows', 'carnacki the ghost finder', 'the jewel of seven stars', 'the lair of the white worm', 'uncle silas', 'the house on the borderland', 'gothic horror', 'tales of terror and mystery', 'the gothic christmas shelf'] },
    { id: 'victorian', label: 'Victorian era',
      triggers: ['victorian', 'victorians'],
      terms: ['victorian'],
      authors: ['bram stoker', 'robert louis stevenson', 'oscar wilde', 'arthur conan doyle', 'charles dickens', 'charlotte bronte', 'emily bronte', 'joseph sheridan le fanu', 'j sheridan le fanu', 'lewis carroll', 'henry james', 'george eliot', 'anthony trollope'],
      titles: [] },
    { id: 'mars', label: 'Mars',
      triggers: ['mars', 'martian', 'martians', 'barsoom', 'red planet'],
      terms: ['mars'],
      authors: ['edgar rice burroughs', 'garrett p serviss'],
      titles: ['a princess of mars', 'the gods of mars', 'the chessmen of mars', 'the warlord of mars', "edison's conquest of mars", 'the mars collection'] },
    { id: 'space-scifi', label: 'Space & science fiction',
      triggers: ['space', 'moon', 'lunar', 'planet', 'planets', 'planetary', 'alien', 'aliens', 'spaceship', 'spaceships', 'rocket', 'interplanetary', 'sci fi', 'scifi', 'science fiction', 'futuristic', 'future', 'dystopia', 'dystopian', 'utopia', 'utopian', 'time travel', 'time machine', 'invisible', 'scientific romance'],
      terms: ['moon', 'mars', 'space', 'worlds', 'science fiction', 'scifi'],
      authors: ['h g wells', 'jules verne', 'edgar rice burroughs', 'olaf stapledon', 'yevgeny zamyatin', 'e m forster', 'edward bellamy', 'garrett p serviss', 'a merritt', 'm p shiel'],
      titles: ['the time machine', 'the war of the worlds', 'the first men in the moon', 'from the earth to the moon and around the moon', 'the invisible man', 'the island of doctor moreau', 'the sleeper awakes', 'looking backward', 'we', 'the machine stops', 'last and first men', 'star maker', 'a princess of mars', "edison's conquest of mars", 'the moon pool', 'the purple cloud', 'the lost world', 'the land that time forgot', "at the earth's core", 'hector servadac'] },
    { id: 'detective', label: 'Detective & mystery',
      triggers: ['detective', 'detectives', 'sherlock', 'holmes', 'mystery', 'mysteries', 'murder', 'baskervilles', 'sleuth', 'whodunit', 'crime fiction'],
      terms: ['mystery', 'baskervilles', 'holmes'],
      authors: ['arthur conan doyle'],
      titles: ['the hound of the baskervilles', 'tales of terror and mystery', 'the hound of the baskervilles — audiobook'] },
    { id: 'adventure', label: 'Adventure, sea & exploration',
      triggers: ['adventure', 'adventures', 'sea', 'ocean', 'sailor', 'sailors', 'sailing', 'whale', 'pirate', 'pirates', 'treasure', 'island', 'islands', 'jungle', 'tarzan', 'voyage', 'journey', 'exploration', 'explorer', 'safari', 'wild', 'wolves', 'dog', 'dogs'],
      terms: ['adventure', 'sea', 'island', 'treasure', 'voyage'],
      authors: ['jules verne', 'robert louis stevenson', 'h rider haggard', 'jack london', 'edgar rice burroughs', 'arthur conan doyle', 'joseph conrad', 'herman melville', 'alexandre dumas'],
      titles: ['treasure island', 'twenty thousand leagues under the seas', 'the mysterious island', 'a journey to the centre of the earth', 'around the world in eighty days', "king solomon's mines", 'she', 'tarzan of the apes', 'the call of the wild', 'white fang', 'the sea wolf', 'moby dick', 'heart of darkness', 'the lost world', 'the count of monte cristo'] },
    { id: 'philosophy', label: 'Philosophy',
      triggers: ['philosophy', 'philosophical', 'philosopher', 'philosophers', 'ethics', 'metaphysics', 'political philosophy', 'wisdom', 'stoic', 'stoicism', 'stoics', 'meditations', 'existential'],
      terms: ['philosophy', 'stoic', 'ethics'],
      authors: ['plato', 'aristotle', 'marcus aurelius', 'seneca', 'epictetus', 'friedrich nietzsche', 'immanuel kant', 'john stuart mill', 'rene descartes', 'john locke', 'david hume', 'thomas hobbes', 'jean jacques rousseau', 'niccolo machiavelli', 'laozi', 'xenophon', 'diogenes laertius', 'montesquieu', 'jeremy bentham', 'saint augustine', 'thomas more', 'sun tzu'],
      titles: ['meditations', 'tao te ching', 'the republic', 'the prince', 'thus spoke zarathustra', 'beyond good and evil', 'on liberty', 'utilitarianism', 'letters from a stoic', 'enchiridion & discourses', 'the nicomachean ethics', 'leviathan', 'the social contract', 'utopia', 'the art of war'] },
    { id: 'poetry', label: 'Poetry',
      triggers: ['poetry', 'poem', 'poems', 'poet', 'poets', 'verse', 'sonnets', 'sonnet', 'odes'],
      terms: ['poems', 'poetry', 'sonnets'],
      authors: ['emily dickinson', 'percy bysshe shelley', 'john keats', 'lord byron', 'william blake', 'christina rossetti', 'michelangelo buonarroti', 'william shakespeare'],
      titles: ['selected poems', 'poems of emily dickinson', 'odes and selected poems', 'songs of innocence and of experience', 'michelangelo'] },
    { id: 'romance-classic', label: 'Classic novels & romance',
      triggers: ['romance', 'romantic', 'love story', 'love stories', 'regency', 'austen', 'bronte', 'marriage'],
      terms: ['romance'],
      authors: ['jane austen', 'charlotte bronte', 'emily bronte', 'george eliot', 'virginia woolf', 'gustave flaubert', 'leo tolstoy', 'kate chopin', 'charlotte perkins gilman'],
      titles: ['pride and prejudice', 'sense and sensibility', 'jane eyre', 'wuthering heights', 'middlemarch', 'anna karenina', 'madame bovary'] },
    { id: 'russian', label: 'Russian literature',
      triggers: ['russian', 'russia', 'dostoevsky', 'dostoyevsky', 'tolstoy', 'chekhov', 'gogol', 'turgenev'],
      terms: ['russian'],
      authors: ['fyodor dostoevsky', 'leo tolstoy', 'anton chekhov', 'nikolai gogol', 'maxim gorky', 'yevgeny zamyatin'],
      titles: ['crime and punishment', 'notes from underground', 'the brothers karamazov', 'anna karenina', 'the overcoat and other stories', 'the lady with the dog and other stories', 'selected stories', 'we'] },
    { id: 'kids', label: 'Children & Hugo',
      triggers: ['kids', 'kid', 'children', 'child', 'childrens', 'hedgehog', 'hugo', 'picture book', 'picture books', 'bedtime'],
      terms: ['hedgehog'],
      authors: [],
      categories: ['kids'],
      titles: ['hugo the hedgehog and the forest path', 'hugo the hedgehog and the race to the animal hospital'] },
    { id: 'christmas', label: 'Christmas',
      triggers: ['christmas', 'xmas', 'festive', 'holiday', 'holidays'],
      terms: ['christmas'],
      authors: ['charles dickens'],
      titles: ['a christmas carol', 'the gothic christmas shelf', 'three great novels'] },
    { id: 'ancient-history', label: 'Ancient world & history',
      triggers: ['ancient', 'greek', 'greece', 'roman', 'rome', 'caesar', 'history', 'historical', 'war', 'wars', 'empire', 'classical antiquity'],
      terms: ['war', 'history'],
      authors: ['homer', 'plato', 'aristotle', 'sophocles', 'virgil', 'julius caesar', 'tacitus', 'suetonius', 'thucydides', 'xenophon', 'sun tzu'],
      titles: ['the odyssey', 'the iliad', 'the aeneid', 'the gallic war', 'the twelve caesars', 'the annals', 'history of the peloponnesian war', 'the art of war', 'oedipus the king oedipus at colonus and antigone', 'beowulf'] },
    { id: 'services-publish', label: 'Publishing services',
      triggers: ['publish', 'publishing', 'published', 'self publish', 'self publishing', 'kdp', 'isbn', 'manuscript', 'author', 'authors', 'writer', 'writers', 'write a book', 'my book'],
      terms: ['publish', 'publishing', 'kdp', 'manuscript'],
      authors: [], titles: [], servicesOnly: true },
    { id: 'services-cover', label: 'Cover & design services',
      triggers: ['cover design', 'cover', 'design my cover', 'book cover', 'blurb', 'back cover'],
      terms: ['cover', 'blurb'],
      authors: [], titles: [], servicesOnly: true },
    { id: 'services-edit', label: 'Editing services',
      triggers: ['edit', 'editing', 'editor', 'proofread', 'proofreading', 'copy edit', 'copy editing', 'copyedit'],
      terms: ['editing', 'edit', 'proofreading'],
      authors: [], titles: [], servicesOnly: true },
    { id: 'services-web', label: 'Website & marketing services',
      triggers: ['website', 'web site', 'storefront', 'marketing', 'promote', 'promotion', 'social media', 'google business', 'online store', 'sell my book', 'launch'],
      terms: ['website', 'store', 'marketing', 'promotion', 'launch', 'social'],
      authors: [], titles: [], servicesOnly: true }
  ];

  /* "Something like X" similarity clusters — authors shelved near each
     other, so a likeness request returns the author first and their
     shelf-neighbours after. Keyed by normalised creator name. */
  var BW_SMART_CLUSTERS = {
    'fyodor dostoevsky': ['leo tolstoy', 'nikolai gogol', 'anton chekhov', 'maxim gorky', 'yevgeny zamyatin'],
    'leo tolstoy': ['fyodor dostoevsky', 'nikolai gogol', 'anton chekhov', 'gustave flaubert'],
    'anton chekhov': ['fyodor dostoevsky', 'nikolai gogol', 'maxim gorky', 'leo tolstoy'],
    'h g wells': ['jules verne', 'edgar rice burroughs', 'olaf stapledon', 'yevgeny zamyatin', 'e m forster', 'edward bellamy'],
    'jules verne': ['h g wells', 'edgar rice burroughs', 'h rider haggard', 'arthur conan doyle', 'robert louis stevenson'],
    'edgar rice burroughs': ['h g wells', 'jules verne', 'a merritt', 'garrett p serviss', 'jack london'],
    'bram stoker': ['mary shelley', 'joseph sheridan le fanu', 'j sheridan le fanu', 'robert louis stevenson', 'oscar wilde', 'arthur conan doyle'],
    'mary shelley': ['bram stoker', 'robert louis stevenson', 'oscar wilde', 'h g wells', 'joseph sheridan le fanu', 'j sheridan le fanu'],
    'arthur conan doyle': ['bram stoker', 'robert louis stevenson', 'h rider haggard', 'jules verne', 'edgar rice burroughs'],
    'jane austen': ['charlotte bronte', 'emily bronte', 'george eliot', 'virginia woolf'],
    'charlotte bronte': ['jane austen', 'emily bronte', 'george eliot', 'charles dickens'],
    'emily bronte': ['charlotte bronte', 'jane austen', 'george eliot', 'charles dickens'],
    'charles dickens': ['charlotte bronte', 'emily bronte', 'george eliot', 'leo tolstoy', 'mark twain'],
    'marcus aurelius': ['seneca', 'epictetus', 'plato', 'aristotle', 'laozi'],
    'plato': ['aristotle', 'marcus aurelius', 'seneca', 'sophocles', 'homer'],
    'friedrich nietzsche': ['immanuel kant', 'john stuart mill', 'plato', 'marcus aurelius'],
    'jack london': ['edgar rice burroughs', 'joseph conrad', 'herman melville', 'robert louis stevenson'],
    'oscar wilde': ['bram stoker', 'robert louis stevenson', 'mary shelley', 'henrik ibsen'],
    'mark twain': ['charles dickens', 'stephen leacock', 'herman melville', 'harriet beecher stowe']
  };
  /* Spelling variants of famous names a shopper may type — folded before
     fuzzy matching so the variant itself counts as the author. */
  var BW_SMART_NAME_VARIANTS = {
    'dostoyevsky': 'dostoevsky', 'dostoevskiy': 'dostoevsky', 'dostoyevski': 'dostoevsky',
    'dostoevski': 'dostoevsky', 'dostoevsky': 'dostoevsky', 'chekov': 'chekhov',
    'tchekhov': 'chekhov', 'shakspeare': 'shakespeare', 'shakespere': 'shakespeare',
    'stokker': 'stoker', 'shelly': 'shelley', 'dickins': 'dickens',
    'burrough': 'burroughs', 'burrougs': 'burroughs', 'tolstoi': 'tolstoy',
    'nietzche': 'nietzsche', 'neitzsche': 'nietzsche', 'austin': 'austen',
    'wild': 'wilde', 'poe': 'poe'
  };

  function bwSmartEditDistance(a, b) {
    if (a === b) return 0;
    var la = a.length, lb = b.length;
    if (Math.abs(la - lb) > 2) return 99;
    var prev = [], cur = [], i, j;
    for (j = 0; j <= lb; j++) prev[j] = j;
    for (i = 1; i <= la; i++) {
      cur[0] = i;
      for (j = 1; j <= lb; j++) {
        var cost = a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1;
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      }
      var tmp = prev; prev = cur; cur = tmp;
    }
    return prev[lb];
  }
  /* Fuzzy hit: same first letter, bounded distance (1 for words up to
     7 letters, 2 for longer). Strict enough that nonsense words
     ("xyzzy", "blorp") match nothing on the shelf. */
  function bwSmartFuzzyHit(tok, words) {
    if (!tok || tok.length < 4) return false;
    if (BW_SMART_NAME_VARIANTS[tok]) tok = BW_SMART_NAME_VARIANTS[tok];
    for (var i = 0; i < words.length; i++) {
      var w = words[i];
      if (w.length < 4) continue;
      if (w.charAt(0) !== tok.charAt(0)) continue;
      var maxD = Math.max(tok.length, w.length) >= 8 ? 2 : 1;
      if (bwSmartEditDistance(tok, w) <= maxD) return true;
    }
    return false;
  }
  function bwSmartFoldVariant(tok) {
    return BW_SMART_NAME_VARIANTS[tok] || tok;
  }
  function bwSmartSingular(tok) {
    return (tok.length > 3 && tok.charAt(tok.length - 1) === 's') ? tok.slice(0, -1) : tok;
  }

  function bwSmartParseQuery(raw) {
    var norm = bwSmartNorm(raw);
    var likeAuthor = '';
    var likeMatch = norm.match(/(?:something like|books like|book like|similar to|in the style of|like)\s+(.+)$/);
    var workNorm = norm;
    if (likeMatch && likeMatch[1]) {
      likeAuthor = likeMatch[1].replace(/^(the|a|an)\s+/, '').trim();
      workNorm = norm.slice(0, likeMatch.index).trim();
    }
    var allTokens = bwSmartTokens(workNorm);
    if (likeAuthor) allTokens = allTokens.concat(bwSmartTokens(likeAuthor));
    var contentTokens = allTokens.filter(function (t) { return !BW_SMART_STOPWORDS[t]; });
    if (!contentTokens.length) contentTokens = allTokens.slice();
    var folded = contentTokens.map(bwSmartFoldVariant);
    /* Topic detection runs over the full normalised query (so multi-word
       triggers like "science fiction" and "cover design" can fire) plus
       the singular-folded content tokens. */
    var probe = ' ' + norm + ' ';
    var probeSingular = ' ' + folded.map(bwSmartSingular).join(' ') + ' ';
    var topics = [];
    BW_SMART_TOPICS.forEach(function (topic) {
      var hit = topic.triggers.some(function (tr) {
        return probe.indexOf(' ' + tr + ' ') > -1 || probe.indexOf(' ' + tr + ',') > -1 ||
          probeSingular.indexOf(' ' + tr + ' ') > -1;
      });
      if (hit) topics.push(topic);
    });
    return {
      raw: (raw || '').toString(), norm: norm, tokens: allTokens,
      contentTokens: folded, likeAuthor: bwSmartNorm(likeAuthor),
      topics: topics,
      topicIds: topics.map(function (t) { return t.id; })
    };
  }

  /* Word-boundary containment: true when phrase occurs in hay bounded by
     non-word characters. Plain substring matching is not safe for the
     short topic entries — the title "We" sits inside "waldweg", and
     "she" inside half the catalogue. */
  function bwSmartPhraseIn(hay, phrase) {
    if (!phrase) return false;
    var idx = hay.indexOf(phrase);
    while (idx > -1) {
      var before = idx === 0 ? '' : hay.charAt(idx - 1);
      var after = idx + phrase.length >= hay.length ? '' : hay.charAt(idx + phrase.length);
      if (!/[a-z0-9\u0400-\u04FF']/.test(before) && !/[a-z0-9\u0400-\u04FF']/.test(after)) return true;
      idx = hay.indexOf(phrase, idx + 1);
    }
    return false;
  }
  /* Topic match strength: a title that IS the topic (Dracula for
     vampires, a Mars title for Mars) earns the full weight; the topic's
     author alone earns less (Burroughs also wrote Tarzan — a Mars query
     may show it, but low); a lone topic word buried in a long description
     earns least, so a passing mention never outranks a real match. A
     topic with a categories list (kids) only matches inside them,
     apart from its named titles. */
  function bwSmartTopicStrength(topic, p, titleN, creatorN, hayN, titleKey) {
    var i, strength = 0;
    for (i = 0; i < topic.titles.length; i++) {
      if (titleKey === topic.titles[i] || bwSmartPhraseIn(titleN, topic.titles[i])) strength = Math.max(strength, 38);
    }
    for (i = 0; i < topic.terms.length; i++) {
      if (bwSmartPhraseIn(titleN, topic.terms[i])) strength = Math.max(strength, 38);
    }
    if (topic.categories && topic.categories.indexOf(p.category) === -1 && strength < 38) return 0;
    for (i = 0; i < topic.authors.length; i++) {
      if (creatorN.indexOf(topic.authors[i]) > -1) strength = Math.max(strength, 24);
    }
    for (i = 0; i < topic.terms.length; i++) {
      if (bwSmartPhraseIn(hayN, topic.terms[i])) strength = Math.max(strength, 18);
    }
    return strength;
  }

  /* Score one product against a parsed query. legacyHit (optional) is the
     callers' existing Cyrillic-aware match for the same product — a true
     legacy hit always keeps the product in the results. */
  function bwSmartScore(p, parsed, legacyHit) {
    var titleN = bwSmartNorm(p.title);
    var creatorN = bwSmartNorm(p.creator);
    var titleKey = bwSmartTitleKey(p.title);
    var descN = bwSmartNorm([p.description, p.excerpt, p.badge, p.category,
      (p.formats || []).join(' ')].filter(Boolean).join(' '));
    var hayN = titleN + ' ' + creatorN + ' ' + descN;
    var titleWords = bwSmartTokens(p.title);
    var creatorWords = bwSmartTokens(p.creator);
    var nameWords = titleWords.concat(creatorWords);
    var score = 0;

    var phrase = parsed.contentTokens.join(' ');
    if (phrase && phrase.indexOf(' ') > -1) {
      if (titleN.indexOf(phrase) > -1) score += 120;
      else if (creatorN.indexOf(phrase) > -1) score += 100;
    }
    parsed.contentTokens.forEach(function (tok) {
      var sing = bwSmartSingular(tok);
      var exactName = titleWords.indexOf(tok) > -1 || creatorWords.indexOf(tok) > -1 ||
        titleWords.indexOf(sing) > -1 || creatorWords.indexOf(sing) > -1;
      if (exactName) {
        if (titleWords.indexOf(tok) > -1 || titleWords.indexOf(sing) > -1) score += 34;
        if (creatorWords.indexOf(tok) > -1 || creatorWords.indexOf(sing) > -1) score += 30;
      } else if (tok.length > 1) {
        /* Substring and description credit only for tokens of 2+ letters:
           a one-letter token ("h", "g" in H. G. Wells) substring-matches
           nearly every product on the shelf. */
        if (titleN.indexOf(tok) > -1) score += 16;
        if (creatorN.indexOf(tok) > -1) score += 14;
        if (descN.indexOf(tok) > -1) score += 8;
        if (bwSmartFuzzyHit(tok, nameWords)) score += 22;
      }
    });

    var topicHits = 0;
    parsed.topics.forEach(function (topic) {
      if (topic.servicesOnly && p.category !== 'services') return;
      var strength = bwSmartTopicStrength(topic, p, titleN, creatorN, hayN, titleKey);
      if (strength > 0) {
        score += strength; topicHits++;
        if (p.category === 'services' && topic.servicesOnly) score += 22;
      }
    });
    if (topicHits >= 2) score += 30; /* e.g. scary + Victorian together */

    if (parsed.likeAuthor) {
      var la = parsed.likeAuthor;
      var laWords = bwSmartTokens(la);
      var authorHit = creatorN.indexOf(la) > -1 || laWords.some(function (w) {
        return creatorWords.indexOf(bwSmartFoldVariant(w)) > -1 || bwSmartFuzzyHit(w, creatorWords);
      });
      if (authorHit) score += 90;
      else {
        /* Find the cluster keyed by any catalogue spelling of the author. */
        var cluster = null;
        Object.keys(BW_SMART_CLUSTERS).forEach(function (key) {
          if (cluster) return;
          if (key.indexOf(la) > -1 || la.indexOf(key.split(' ').pop()) > -1 ||
              laWords.some(function (w) { return key.indexOf(bwSmartFoldVariant(w)) > -1; })) {
            cluster = BW_SMART_CLUSTERS[key];
          }
        });
        if (cluster && cluster.indexOf(creatorN) > -1) score += 36;
        else if (cluster) {
          for (var ci = 0; ci < cluster.length; ci++) {
            if (creatorN.indexOf(cluster[ci].split(' ').pop()) > -1) { score += 20; break; }
          }
        }
      }
    }

    if (legacyHit) score = Math.max(score, 55);
    return score;
  }

  var BW_SMART_THRESHOLD = 20;

  /* Ranked search over a catalogue array. Returns [{item, score}] sorted
     by score, then featured, then title. Empty query returns everything
     at score 0 (plain browsing). legacyHitFn(item) is optional. */
  function bwSmartSearch(items, rawQuery, legacyHitFn) {
    var parsed = bwSmartParseQuery(rawQuery);
    if (!parsed.norm) {
      return { parsed: parsed, results: items.map(function (item) { return { item: item, score: 0 }; }) };
    }
    var scored = [];
    items.forEach(function (item) {
      var legacy = false;
      if (legacyHitFn) { try { legacy = !!legacyHitFn(item); } catch (e) { legacy = false; } }
      var s = bwSmartScore(item, parsed, legacy);
      if (s >= BW_SMART_THRESHOLD) scored.push({ item: item, score: s });
    });
    scored.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      var fa = a.item.featured ? 1 : 0, fb = b.item.featured ? 1 : 0;
      if (fb !== fa) return fb - fa;
      return String(a.item.title || '').localeCompare(String(b.item.title || ''));
    });
    return { parsed: parsed, results: scored };
  }

  function bwSmartDescribe(parsed) {
    if (!parsed) return '';
    var labels = [];
    parsed.topics.forEach(function (t) { if (labels.indexOf(t.label) === -1) labels.push(t.label); });
    if (parsed.likeAuthor) labels.push('like ' + parsed.likeAuthor);
    return labels.join(' · ');
  }

  window.BWSmartSearch = {
    parseQuery: bwSmartParseQuery,
    score: bwSmartScore,
    search: bwSmartSearch,
    describe: bwSmartDescribe,
    norm: bwSmartNorm,
    threshold: BW_SMART_THRESHOLD,
    topics: BW_SMART_TOPICS
  };
})();
