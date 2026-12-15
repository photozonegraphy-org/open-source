'use strict';
const CertDesign = (() => {
    const themes = [
        ['Maritime', '#ffffff', '#122d49', '#ad803d', 'navy blue and antique gold'],
        ['Forest', '#ffffff', '#113e37', '#a18141', 'forest green with brass accents'],
        ['Garnet', '#ffffff', '#621c33', '#b1874a', 'burgundy maroon gold'],
        ['Carbon', '#f7f8f9', '#141619', '#545d66', 'black and white grey monochrome'],
        ['Cobalt', '#ffffff', '#152445', '#244dca', 'vivid blue white'],
        ['Violet', '#f6f4ff', '#342761', '#8055ad', 'lavender purple'],
        ['Copper', '#fffafa', '#412023', '#b85532', 'rust copper orange'],
        ['Midnight', '#122438', '#ffffff', '#e2be79', 'dark navy background gold'],
        ['Emerald', '#103a31', '#ffffff', '#abdaca', 'dark green background'],
        ['Onyx', '#1c1c20', '#ffffff', '#ecbe75', 'black background gold'],
        ['Cherry', '#ffffff', '#231e25', '#b41942', 'red cherry'],
        ['Teal', '#f3fafb', '#10394b', '#037876', 'teal turquoise'],
        ['Azure', '#ecf4ff', '#102b50', '#1c70b2', 'sky blue light'],
        ['Orchid', '#fcf6fa', '#55203f', '#af4579', 'rose pink'],
    ];
    const layouts = [
        [
            'Academy',
            'Certificate of Achievement',
            'cinzel',
            'cormorant-garamond',
            0,
            'formal academic university graduation honors elegant engraved double line border laurel crown',
        ],
        [
            'Folio',
            'Certificate of Completion',
            'inter',
            'libre-baskerville',
            4,
            'modern corporate course training workshop clean asymmetric typography minimalist left aligned',
        ],
        [
            'Heritage',
            'Certificate of Merit',
            'eb-garamond',
            'great-vibes',
            1,
            'vintage heritage traditional ornate calligraphy distinguished award',
        ],
        [
            'Exhibition',
            'Exhibition Selection',
            'bodoni-moda',
            'playfair-display',
            3,
            'fine art gallery photography exhibition photo contest jury selection editorial',
        ],
        [
            'Gala',
            'Award of Excellence',
            'cinzel',
            'cormorant-garamond',
            7,
            'dark luxury golden gala winner first prize prestigious award',
        ],
        [
            'Field',
            'Certificate of Appreciation',
            'marcellus',
            'allura',
            1,
            'nature environment volunteer gratitude charity appreciation botanical leaves',
        ],
        [
            'Summit',
            'Participation Award',
            'oswald',
            'montserrat',
            10,
            'sport race competition championship bold geometric athletic participation',
        ],
        [
            'Ledger',
            'Certificate of Service',
            'libre-baskerville',
            'baskervville',
            2,
            'official professional service recognition traditional law formal',
        ],
        [
            'Studio',
            'Design Fellowship',
            'space-grotesk',
            'space-grotesk',
            5,
            'creative contemporary design studio innovation colorful design fellowship',
        ],
        [
            'Milestone',
            'Course Completion',
            'inter',
            'inter',
            11,
            'technology digital engineering software course training online professional',
        ],
        [
            'Guild',
            'Certificate of Membership',
            'cinzel-decorative',
            'eb-garamond',
            9,
            'exclusive club guild membership dark art deco geometric border',
        ],
        [
            'Encore',
            'Certificate of Excellence',
            'prata',
            'parisienne',
            13,
            'music dance arts recital festival classic graceful script',
        ],
        [
            'Scholar',
            'Diploma of Achievement',
            'eb-garamond',
            'eb-garamond',
            0,
            'portrait diploma school student academic formal traditional',
        ],
        [
            'Collective',
            'Community Award',
            'montserrat',
            'lora',
            8,
            'community team group collaboration recognition contemporary arch',
        ],
        [
            'Junior',
            'Award of Achievement',
            'bangers',
            'nunito',
            12,
            'children kids school playful fun stars classroom',
        ],
        ['Medallion', 'EXCELLENCE', 'cinzel', 'marcellus', 2, 'round badge seal medal square emblem'],
        ...[
            [
                'Atlas',
                'Fellowship Award',
                'marcellus',
                'baskervville',
                0,
                'travel explorer geography research international fellowship achievement compass',
            ],
            [
                'Faculty',
                'Diploma of Honor',
                'eb-garamond',
                'cinzel',
                2,
                'traditional academic portrait university school diploma honors graduation cap',
            ],
            [
                'Podium',
                'First Prize',
                'oswald',
                'montserrat',
                9,
                'first place champion winner sports competition trophy',
            ],
            [
                'Recital',
                'Performance Award',
                'prata',
                'great-vibes',
                7,
                'concert music instrument orchestra violin piano performance award',
            ],
            [
                'Press',
                'Editorial Selection',
                'bodoni-moda',
                'eb-garamond',
                3,
                'journalism editorial newspaper magazine literature book publisher award',
            ],
            [
                'Frame No. 1',
                'Selected Photographer',
                'space-grotesk',
                'inter',
                10,
                'photo exhibition editorial photography camera minimalist monochrome red photographer',
            ],
            [
                'Foundry',
                'Innovation Award',
                'archivo',
                'space-grotesk',
                4,
                'startup innovation product development engineering technology bold geometric blue',
            ],
            [
                'Trail',
                'Expedition Leader',
                'oswald',
                'marcellus',
                1,
                'outdoor hiking adventure camp leadership mountains wilderness landscape',
            ],
            [
                'Orchard',
                'Certificate of Gratitude',
                'cormorant-garamond',
                'parisienne',
                1,
                'gratitude garden organic nature floral botanical wedding anniversary',
            ],
            [
                'Patron',
                'Patron of the Arts',
                'cinzel',
                'baskervville',
                2,
                'contribution arts donation elegant ornate traditional patron sponsorship',
            ],
            [
                'Charter',
                'Charter Member',
                'marcellus',
                'eb-garamond',
                8,
                'club association founder special member charter society membership',
            ],
            [
                'Meridian',
                'Training Certificate',
                'inter',
                'lora',
                11,
                'clean professional corporate training education course completion',
            ],
            [
                'Pulse',
                'Volunteer Recognition',
                'montserrat',
                'lora',
                13,
                'volunteering health care support kindness heart charity recognition',
            ],
            [
                'Signal',
                'Design Distinction',
                'space-grotesk',
                'montserrat',
                5,
                'design creative contemporary geometric festival playful abstract illustration',
            ],
            [
                'Sprint',
                'FINISHER',
                'oswald',
                'oswald',
                6,
                'marathon running athletics finisher sport race medal badge',
            ],
            [
                'Laureate',
                'LAUREATE',
                'cinzel',
                'baskervville',
                7,
                'luxury academic honors gold round badge seal award',
            ],
        ],
    ];
    const elements = [
        'Rectangle',
        'Oval',
        'Line',
        'Diamond',
        'Triangle',
        'Hexagon',
        'Star',
        'Rosette',
        'Seal',
        'Laurel',
        'Branch',
        'Sunburst',
        'Ribbon',
        'Banner',
        'Shield',
        'Book',
        'Crown',
        'Camera',
        'Aperture',
        'Corner',
        'Flourish',
        'Divider',
        'Cross',
        'Wave',
        'Orbit',
        'Frame',
        'Deco',
        'Stamp',
        'Star ring',
        'Grid',
        'Leaf',
        'Check',
        'Engraving',
        'Braid',
        'Fan',
        'Pillar',
        'Sun',
        'Gem',
        'Plus ring',
        'Petals',
        ...[
            'Compass',
            'Trophy',
            'Nib',
            'Graduation cap',
            'Summit',
            'Script mark',
            'Quatrefoil',
            'Filigree',
            'Spiral',
            'Maze',
            'Decagon',
            'Chevron',
            'Facets',
            'Crosshair',
            'Music',
            'Oak sprig',
            'Shutter',
            'Diamond chain',
            'Rays',
            'Steps',
            'Roundel',
            'Wings',
            'Heart',
            'Lightning',
        ],
    ];
    const sizes = {
        A4: [297, 210],
        Letter: [279.4, 215.9],
        A3: [420, 297],
        A5: [210, 148],
        Legal: [355.6, 215.9],
        Tabloid: [431.8, 279.4],
        B5: [250, 176],
        '8 × 10 in': [254, 203.2],
        '5 × 7 in': [177.8, 127],
        Square: [210, 210],
        Badge: [100, 100],
        'Business card': [85, 55],
        Wide: [320, 180],
    };
    const shape = (kind, x, y, w, h, ink, extra = {}) => ({
        type: 'shape',
        kind,
        x,
        y,
        w,
        h,
        ink,
        angle: 0,
        opacity: 100,
        ...extra,
    });
    const text = (txt, x, y, w, h, font, ink, spacing = 0, align = 'Center') => ({
        type: 'text',
        txt,
        x,
        y,
        w,
        h,
        font,
        ink,
        spacing,
        align,
        angle: 0,
        opacity: 100,
    });
    const qr = (x, y, w) => ({ type: 'qr', x, y, w, h: w, angle: 0, opacity: 100, ink: '#10191f', ecc: 'M' });
    const families =
        'Regent|Index|Arcade|Column|Studio|Regatta|Portico|Trellis|Folio|Horizon|Ledger|Mosaic|Beacon|Laurel Court|Prism|Archway|Heritage|Edition|Cascade|Terrace|Gala|Keystone|Linework|Spectrum|Monument'.split(
            '|',
        );
    const occasions = [
        ['Diploma', 'Diploma of Honor', 'Graduation cap', 'education university graduate'],
        ['Workshop', 'Workshop Completion', 'Book', 'training course seminar'],
        ['Service', 'Distinguished Service', 'Shield', 'public service commitment'],
        ['Exhibition', 'Exhibition Selection', 'Camera', 'photography gallery selection'],
        ['Athletics', 'Athletic Excellence', 'Trophy', 'sports race champion'],
        ['Music', 'Musical Achievement', 'Music', 'performance concert recital'],
        ['Leadership', 'Leadership Award', 'Crown', 'business management leadership'],
        ['Volunteer', 'Volunteer Recognition', 'Heart', 'charity community care'],
        ['Innovation', 'Innovation Award', 'Orbit', 'technology research science'],
        ['Fellowship', 'Research Fellowship', 'Compass', 'academic scholarship'],
        ['Design', 'Design Excellence', 'Facets', 'art creative graphic design'],
        ['Writing', 'Literary Merit', 'Nib', 'author writing journalism'],
        ['Membership', 'Certificate of Membership', 'Seal', 'association society membership'],
        ['Attendance', 'Certificate of Attendance', 'Check', 'attendance participation'],
        ['Environment', 'Environmental Stewardship', 'Leaf', 'sustainability nature conservation'],
        ['Appreciation', 'Certificate of Appreciation', 'Laurel', 'gratitude thank you'],
        ['Adventure', 'Expedition Award', 'Summit', 'mountains travel'],
        ['Honors', 'Award of Distinction', 'Star', 'honor award excellence'],
        ['Mentor', 'Outstanding Mentor', 'Oak sprig', 'teacher mentor coach'],
        ['Partnership', 'Partnership Award', 'Wings', 'sponsor collaboration partner'],
    ];
    const formats = [
        'A4',
        'Letter',
        'A4 portrait',
        'Instagram square',
        'Letter portrait',
        'A5',
        'Instagram portrait',
        'Wide',
        'Tabloid',
        'A3',
    ];
    Object.assign(sizes, {
        'A4 portrait': [210, 297],
        'Letter portrait': [215.9, 279.4],
        'Instagram square': [182.88, 182.88],
        'Instagram portrait': [182.88, 228.6],
        Story: [182.88, 325.12],
        A6: [148, 105],
        Executive: [266.7, 184.15],
        A2: [594, 420],
    });
    const sets =
        'Blossom|Sunwheel|Compass rose|Jewelled seal|Ribbon fan|Orbital|Mandala|Prismatic|Aster|Snowflake|Scallop|Stripes|Peaks|Weave|Confetti|Spokes|Tile|Arch|Wreath|Ripple'.split(
            '|',
        );
    const ornaments = new Map();
    for (const [family, k] of sets.entries())
        for (let v = 0; v < 25; v++) {
            const name = k + ' ' + String(v + 1).padStart(2, '0');
            elements.push(name);
            ornaments.set(name, { family, v, k });
        }
    const library = [];
    for (let j = 0; j < 500; j++) {
        const a = j % 25,
            b = Math.floor(j / 25),
            [topic, label, icon, desc] = occasions[b],
            style =
                layouts[
                    [
                        0, 21, 17, 27, 5, 18, 19, 24, 20, 22, 4, 29, 6, 25, 7, 11, 2, 8, 23, 10, 13, 16, 26,
                        28, 12,
                    ][a]
                ];
        const size = formats[(a + 3 * b) % formats.length];
        library.push({ a, b, size, icon, topic });
        layouts.push([
            families[a] + ' · ' + topic,
            label,
            style[2],
            layouts[(b * 3 + a) % 30][3],
            (a * 3 + b * 5) % themes.length,
            desc + ' ' + size + ' ' + style[5],
        ]);
    }
    const editions = [
        'Atelier',
        'Merit',
        'Archive',
        'Guild',
        'Festival',
        'Forum',
        'Academy',
        'Summit',
        'Society',
        'Distinction',
    ];
    const subjects = [
        'Portrait photography',
        'Street photography',
        'Wildlife photography',
        'Landscape photography',
        'Documentary photography',
        'Visual arts',
        'Graphic design',
        'Music',
        'Literature',
        'Athletics',
        'Public service',
        'Teaching',
        'Leadership',
        'Technology',
        'Research',
        'Conservation',
        'Community',
        'Business',
        'Volunteering',
        'Film',
    ];
    const symbols = [
        'Camera',
        'Shutter',
        'Aperture',
        'Summit',
        'Camera',
        'Facets',
        'Nib',
        'Music',
        'Book',
        'Trophy',
        'Shield',
        'Graduation cap',
        'Crown',
        'Orbit',
        'Compass',
        'Leaf',
        'Heart',
        'Seal',
        'Wings',
        'Star',
    ];
    const awards = [
        'Certificate of Appreciation',
        'Award of Merit',
        'Exhibition Selection',
        'Certificate of Membership',
        'First Prize',
        'Certificate of Participation',
        'Certificate of Completion',
        'Leadership Award',
        'Distinguished Service',
        'Award of Excellence',
    ];
    const patterns = [
        'Lace',
        'Arc',
        'Flame',
        'Crest',
        'Ribbon',
        'Lotus',
        'Orbit',
        'Facet',
        'Compass',
        'Bloom',
        'Guilloche',
        'Pinwheel',
        'Soundwave',
        'Knot',
        'Mosaic',
        'Whorl',
        'Fountain',
        'Chevron',
        'Pearl',
        'Halo',
    ];
    for (const [series, prefix] of patterns.entries()) {
        for (let family = 0; family < 20; family++) {
            const k = prefix + ' ' + sets[family];
            sets.push(k);
            for (let v = 0; v < 25; v++) {
                const name = k + ' ' + String(v + 1).padStart(2, '0');
                elements.push(name);
                ornaments.set(name, { family, v, k, series });
            }
        }
    }
    for (let j = 0; j < 5000; j++) {
        const a = j % 25,
            b = Math.floor(j / 25) % 20,
            series = Math.floor(j / 500);
        const topic = subjects[b],
            size = formats[(a + 3 * b + series) % formats.length],
            style = layouts[32 + a];
        const theme = (a + 3 * b + series * 5) % themes.length;
        library.push({ a, b, size, icon: symbols[b], topic, series });
        layouts.push([
            families[a] + ' · ' + editions[series] + ' · ' + topic,
            awards[series],
            layouts[(a + series * 3) % 30][2],
            layouts[(b * 3 + a + series) % 30][3],
            theme,
            topic + ' ' + awards[series] + ' ' + size + ' ' + style[2],
        ]);
    }
    const newTopics = [
        'Fashion photography',
        'Nature photography',
        'Travel photography',
        'Sports photography',
        'Wedding photography',
        'Digital illustration',
        'Architecture',
        'Performing arts',
        'Poetry',
        'Marathon',
        'First aid',
        'Online learning',
        'Entrepreneurship',
        'Software engineering',
        'Robotics',
        'Climate action',
        'Fundraising',
        'Customer service',
        'Mentoring',
        'Cinematography',
    ];
    const newAwards = [
        'Certificate of Achievement',
        'Certificate of Appreciation',
        'Award of Excellence',
        'Professional Certification',
        'Certificate of Attendance',
        'Special Recognition',
        'Certificate of Completion',
        'Outstanding Contribution',
        'Creative Achievement',
        'Honorable Mention',
    ];
    const newSeries = [
        'Press',
        'Signature',
        'Vanguard',
        'Charter',
        'Seminar',
        'Ribbon',
        'Scholars',
        'Patrons',
        'Salon',
        'Honor',
    ];
    for (let j = 0; j < 5000; j++) {
        const a = j % 25,
            b = Math.floor(j / 25) % 20,
            n = Math.floor(j / 500),
            series = 10 + n,
            topic = newTopics[b],
            size = formats[(a + 7 * b + n + 1) % formats.length],
            theme = (3 * a + 5 * b + 9 * n) % themes.length;
        library.push({ a, b, size, icon: symbols[b], topic, series });
        layouts.push([
            families[a] + ' · ' + newSeries[n] + ' · ' + topic,
            newAwards[n],
            layouts[(a + n + 6) % 30][2],
            layouts[(b + n * 2 + 5) % 30][3],
            theme,
            topic + ' ' + newAwards[n] + ' ' + size,
        ]);
    }
    const topics3 =
        'Abstract photography|Aerial photography|Astrophotography|Black and white photography|Commercial photography|Concert photography|Creative portraiture|Fine art photography|Food photography|Macro photography|Mobile photography|Product photography|Travel journalism|Photojournalism|Underwater photography|Studio lighting|Photo editing|Digital imaging|Visual storytelling|Video production|Animation|Calligraphy|Ceramics|Creative writing|Dance|Drawing|Fashion design|Guitar|Illustration|Interior design|Painting|Piano|Poetry reading|Sculpture|Theater|Vocal performance|Web design|Typography|Motion graphics|Sound design|Art history|Biology|Chemistry|Economics|English language|Geography|History|Literature studies|Mathematics|Physics|Academic research|Reading|Public speaking|Debating|Spelling|Science fair|Teamwork|Chess|Innovation challenge|Graduation|Cloud computing|Coding|Data science|Data visualization|Digital marketing|Electronics|Engineering|Game development|Information systems|Product management|Project management|Customer experience|Graphic communications|Business leadership|Employee recognition|Sales performance|Quality assurance|Professional development|Workplace training|Teaching excellence|Animal welfare|Charity|Community outreach|Environmental protection|Public service|Social impact|Volunteer service|Cultural exchange|Youth leadership|Sustainability|Basketball|Cricket|Cycling|Football|Gymnastics|Running|Swimming|Tennis|Yoga|Sportsmanship'.split(
            '|',
        );
    const prizes = [
        'Certificate of Appreciation',
        'Certificate of Achievement',
        'Certificate of Completion',
        'Certificate of Participation',
        'Award of Excellence',
        'Certificate of Attendance',
        'First Place',
        'Special Mention',
        'Outstanding Achievement',
        'Award of Merit',
        'Certificate of Recognition',
        'Distinguished Service',
        'Honorable Mention',
        'Gold Award',
        'Silver Award',
        'Bronze Award',
        'Judges Choice',
        'Community Award',
        'Certificate of Membership',
        'Creative Excellence',
    ];
    const borders =
        'Aurora Cascade Sequin Crestline Lantern Comet Crystal Mosaicwork Prism Lanternlight Cathedral Blooming Eclipse Gemstone Keystone Sundial Garland Lattice Kaleidoscope Solstice Glimmer Iris Starlight Sunray Constellation Opal Meridian Radiant Zodiac Atlas Lacework Gradient Orbiting Medallion Northstar Columnar Diamondwork Celestial Tapestry Rippled'.split(
            ' ',
        );
    for (const [n, prefix] of borders.entries())
        for (let family = 0; family < 20; family++) {
            const k = prefix + ' ' + sets[family];
            sets.push(k);
            for (let v = 0; v < 25; v++) {
                const name = k + ' ' + String(v + 1).padStart(2, '0');
                elements.push(name);
                ornaments.set(name, { family, v, k, series: 20 + n });
            }
        }
    for (let j = 0; j < 50000; j++) {
        const a = j % 25,
            b = Math.floor(j / 25) % 100,
            n = Math.floor(j / 2500),
            topic = topics3[b],
            size = formats[(a + b * 3 + n) % 10],
            theme = (a + b * 5 + n * 3) % themes.length;
        const icon =
            b < 20
                ? ['Camera', 'Aperture', 'Shutter', 'Compass'][b % 4]
                : b < 40
                  ? 'Nib'
                  : b < 60
                    ? 'Book'
                    : b < 80
                      ? 'Orbit'
                      : b < 90
                        ? 'Heart'
                        : 'Trophy';
        library.push({ a, b, size, icon, topic, series: 20 + n });
        layouts.push([
            families[a] + ' · ' + prizes[n] + ' · ' + topic,
            prizes[n],
            layouts[(a + n + 3) % 30][2],
            layouts[(b + n + a + 3) % 30][3],
            theme,
            topic + ' ' + prizes[n] + ' ' + size,
        ]);
    }
    // Keep historical catalog IDs and their palette assignments stable.
    themes.push(
        ['Lagoon', '#f4fcff', '#053b55', '#008e91', 'blue teal green white'],
        ['Oxblood', '#360d22', '#fffafa', '#efb680', 'dark red maroon peach rose gold'],
        ['Flint', '#eceff5', '#101932', '#5662ae', 'slate blue grey silver'],
        ['Paprika', '#ffffff', '#6c1d0c', '#df5524', 'orange red rust'],
        ['Iris', '#261749', '#f9f5ff', '#c5b1ff', 'dark purple lilac violet'],
        ['Juniper', '#eaf5ef', '#0a3525', '#45866a', 'mint green forest'],
        ['Ruby', '#fff6f8', '#731039', '#cb3650', 'pink red garnet'],
        ['Inkstone', '#0b1820', '#e7f7ff', '#69daca', 'dark black cyan teal'],
        ['Indigo', '#faf8ff', '#1c2365', '#7156a5', 'blue purple violet lavender'],
        ['Malachite', '#023832', '#ffffff', '#e3c877', 'dark green gold'],
        ['Graphite', '#15151a', '#ffffff', '#c0c5d0', 'black white silver'],
        ['Cerulean', '#ffffff', '#0c2440', '#008cc7', 'blue sky azure'],
    );
    const atelier_editions =
        'Opal Court|North Pier|Sundial|Arc Light|Grand Salon|Meridian|West Gate|Linden|Palazzo|Crescent|Halftone|Charter Hall|Orchard|Strata|Azimuth|Pavilion|Harbor|Atrium|Eclipse|Cliffside|Equinox|Rosette|Starlight|Tribune|Promenade'.split(
            '|',
        );
    const atelier_disciplines = [
        'Night photography|Fine art portraiture|Photojournalism|Macro photography|Aerial photography|Film editing|Travel photography|Visual storytelling|Fashion photography|Sports photography',
        'Printmaking|Ceramic arts|Textile design|Architectural drawing|Botanical illustration|Motion graphics|Calligraphy|Art conservation|Furniture design|Industrial design',
        'Youth orchestra|Jazz performance|Contemporary dance|Theatre production|Songwriting|Choral music|Spoken word|Sound recording|Classical piano|Festival production',
        'Marine biology|Wildlife conservation|Urban forestry|Climate research|Geology|Space science|Sustainable farming|Wetland restoration|Bird observation|Water conservation',
        'Financial literacy|Entrepreneurship|Customer experience|Public speaking|Project leadership|Innovation strategy|Business writing|Product management|Employee mentoring|Retail excellence',
        'Machine learning|Accessibility design|Web development|Creative coding|Game design|Data visualization|Software engineering|Robotics|User research|Digital literacy',
        'Community health|Youth mentoring|Charity fundraising|Food security|Disaster relief|Animal welfare|Public libraries|Civic leadership|Volunteer service|Community gardens',
        'Academic research|Early education|Literary translation|Language learning|Mathematics olympiad|Debate society|Student leadership|Science fair|Reading challenge|Teaching practice',
        'Trail running|Swimming|Team sports|Cycling|Chess tournament|Youth coaching|Athletics|Marathon|Basketball|Football',
        'Culinary arts|Pastry making|Hospitality|Landscape architecture|Interior design|Jewelry making|Floral design|Travel writing|Poetry|Independent publishing',
    ].flatMap((x) => x.split('|'));
    const atelier_distinctions =
        'Certificate of Appreciation|Certificate of Completion|Award of Distinction|Certificate of Achievement|Certificate of Participation|Jury Selection|Emerging Talent Award|Certificate of Recognition|Leadership Citation|Lifetime Achievement|Annual Fellowship|Mentor of the Year|Gold Medal|Outstanding Contribution|Certificate of Excellence|Special Commendation|Creative Merit Award|Professional Development|Community Impact Award|Honorary Membership'.split(
            '|',
        );
    const atelier_formats = [
        'A4',
        'Letter',
        'A4 portrait',
        'Square',
        'A3',
        'Letter portrait',
        'Wide',
        'A5',
        'Legal',
        'B5',
    ];
    for (let k = 0; k < 50000; k++) {
        const a = k % 25,
            b = Math.floor(k / 25) % 100,
            n = Math.floor(k / 2500);
        const topic = atelier_disciplines[b],
            size = atelier_formats[(a * 3 + b * 7 + n) % atelier_formats.length],
            theme = (a * 7 + b * 3 + n * 11 + 14) % themes.length;
        const icon = [
            'Shutter',
            'Nib',
            'Music',
            'Leaf',
            'Compass',
            'Orbit',
            'Heart',
            'Book',
            'Trophy',
            'Gem',
        ][Math.floor(b / 10)];
        library.push({ a, b, topic, size, icon, series: 40 + n, style: atelier_editions[a] });
        layouts.push([
            atelier_editions[a] + ' · ' + atelier_distinctions[n] + ' · ' + topic,
            atelier_distinctions[n],
            layouts[(a + 3 * n + 7) % 30][2],
            layouts[(a + 2 * b + n + 9) % 30][3],
            theme,
            topic + ' ' + size + ' ' + atelier_editions[a],
        ]);
    }
    const folio_symbols = [
        'PhotoZone Graphy logo',
        'PhotoZone Graphy icon',
        ...'Facebook Instagram LinkedIn YouTube WhatsApp Telegram Twitter X TikTok Pinterest Snapchat Discord GitHub Tumblr Dribbble Vimeo Messenger Spotify Weibo'
            .split(' ')
            .map((s) => s + ' icon'),
    ];
    const seriesNames = [
        'Gilded border',
        'Lattice border',
        'Arch border',
        'Inlaid border',
        'Filigree band',
        'Tiled divider',
        'Compass medallion',
        'Radial rosette',
        'Festival bloom',
        'Stellate crest',
        'Silk ribbon',
        'Spiral ornament',
    ];
    const elementStart = elements.length;
    for (const [style, k] of seriesNames.entries()) {
        for (let v = 0; v < 10000; v++) {
            const name = k + ' ' + String(v + 1).padStart(4, '0');
            elements.push(name);
            ornaments.set(name, { v, k, style, frame: style < 4, band: style >= 4 && style < 6 });
        }
    }
    for (const kind of folio_symbols) {
        elements.push(kind);
        ornaments.set(kind, { symbol: true, k: 'Social & logos' });
    }
    const folio_imprints =
        'Westminster|Lantern Hall|Engraver|Papyrus|Guildhall|Cathedral|South Bank|Westerly|Rainfall|Doric|Almanac|Gallery North|Commons|Bell Tower|Summerhouse|Cypress|Amaranth|Alpine|Windsor|Corniche|Archive|Kingsway|Franklin|Westbrook|Royal Oak|Vellum|Fairfield|East Bay|Botanic|Hearth'.split(
            '|',
        );
    const folio_fields = [
        ...atelier_disciplines,
        ...'Sustainable energy|Microbiology|Student journalism|Film photography|Stage lighting|Bread making|Editorial design|Youth sports|Astrophotography|Documentary film|Volunteering|Faculty development|Public policy|Debate championship|Theatre direction|Customer service|Wildlife rescue|Library science|Conservation photography|Street dance'.split(
            '|',
        ),
    ];
    const folio_honors =
        'Certificate of Excellence|Certificate of Achievement|Letter of Appreciation|Best in Class|Award of Distinction|Jury Prize|Professional Certificate|Graduate Honors|Certificate of Participation|Certificate of Completion|Service Award|Merit Scholarship|Leadership Award|Award of Recognition|Invitation to Fellowship|Honorable Mention|Certificate of Appreciation|Creative Excellence|Distinguished Service|Annual Achievement Award'.split(
            '|',
        );
    for (let i = 0; i < 72000; i++) {
        const a = i % 30,
            b = Math.floor(i / 30) % 120,
            n = Math.floor(i / 3600),
            style = folio_imprints[a],
            topic = folio_fields[b],
            size = atelier_formats[(a * 7 + b * 3 + n) % 10],
            theme = (a + 7 * b + 11 * n) % themes.length;
        library.push({ a, b, topic, size, icon: 'Seal', series: n + 60, style });
        layouts.push([
            style + ' · ' + folio_honors[n] + ' · ' + topic,
            folio_honors[n],
            layouts[(n + 3 * a + 4) % 30][2],
            layouts[(a + b + 3) % 30][3],
            theme,
            topic + ' ' + size + ' ' + style,
        ]);
    }
    // Stable catalog suffix. Each combination is rendered only when opened or previewed.
    const pressStart = layouts.length;
    const pressStyles =
        'Copperplate|Northlight|Pilaster|Lakeshore|Stanza|Foundry|Nocturne|Observatory|Solstice|Riviera|Willow|Letterform|Eastwick|Jordan Hall|Lighthouse|Field Notes|Grand Tour|Crown Point|Fleet Street|Portland|Hampton|Briar|Brookfield|Contour|Inkwell|Sierra|Cedar Hill|Daybreak|Via Nova|Symphony|Walled Garden|West Wing|Concert Hall|Catamaran|Woodblock|Pastorale|Union House|Chapter One|Zenith|Town Hall|Copperfield|Alcove|Manuscript|Pinnacle|Arcadia|Fairmount|Compass Point|Skyline|Hillcrest|Peninsula'.split(
            '|',
        );
    const pressTopics = [
        ...folio_fields,
        ...[
            'Black and white photography|Underwater photography|Editorial photography|Architectural photography|Food photography|Fine art printing|Portrait lighting|Bird photography|Concert photography|Sport photography',
            'Animation direction|Book cover design|Stage production|Folk music|Contemporary painting|Museum studies|Music education|Glass art|Dance performance|Audio production',
            'Open source development|Data engineering|Interface design|Applied mathematics|Web accessibility|Computer science|Cloud computing|Statistical analysis|Technical writing|Scientific illustration',
            'School journalism|Academic writing|Model parliament|Bilingual education|Youth leadership|Literature festival|Engineering design|Geography challenge|Team debate|Spelling competition',
            'Social entrepreneurship|Service excellence|Innovation challenge|Staff recognition|Small business|Responsible tourism|Professional mentoring|Operations management|Team collaboration|Product design',
            'Beach cleanup|Forest restoration|Rural education|Urban planning|Habitat restoration|Community outreach|Student volunteering|Environmental education|Water stewardship|Arts advocacy',
            'Volleyball|Distance running|Youth football|Chess league|Track and field|Mountain biking|Rowing|Adaptive sports|Table tennis|Badminton',
            'Heritage conservation|Furniture restoration|Fashion design|Coffee craft|Documentary storytelling|Landscape design|Oral history|Bookbinding|Museum photography|Cultural exchange',
        ].flatMap((s) => s.split('|')),
    ];
    const pressAwards = [
        ...folio_honors,
        'Prize for Originality',
        'Certificate of Merit',
        'Award for Innovation',
        'Special Recognition',
        'Excellence in Practice',
    ];
    const pressSizes = [
        ...atelier_formats,
        'Instagram square',
        'Instagram portrait',
        'A2',
        'Executive',
        'A6',
    ];
    const pressHead = [
        'cinzel',
        'eb-garamond',
        'montserrat',
        'libre-baskerville',
        'playfair-display',
        'lora',
        'inter',
        'cormorant-garamond',
        'oswald',
        'bodoni-moda',
    ];
    const pressName = [
        'great-vibes',
        'lora',
        'eb-garamond',
        'cormorant-garamond',
        'allura',
        'playfair-display',
        'libre-baskerville',
        'montserrat',
        'inter',
        'cinzel',
    ];
    // The modular offsets permute each style's complete 200 × 25 set.
    for (let awardIndex = 0; awardIndex < pressAwards.length; awardIndex++)
        for (let field = 0; field < pressTopics.length; field++)
            for (let a = 0; a < pressStyles.length; a++) {
                const b = (field + 37 * a) % pressTopics.length,
                    n = (awardIndex + 7 * a + field) % pressAwards.length;
                const style = pressStyles[a],
                    topic = pressTopics[b],
                    award = pressAwards[n],
                    size = pressSizes[(a * 7 + b * 11 + n) % pressSizes.length];
                const theme = (a * 5 + b * 7 + n * 11) % themes.length;
                library.push({ style, a, b, topic, size, series: 80 + n, icon: 'Seal' });
                layouts.push([
                    style + ' · ' + award + ' · ' + topic,
                    award,
                    pressHead[(a + 3 * b + n) % 10],
                    pressName[(3 * a + b + n) % 10],
                    theme,
                    topic,
                ]);
            }
    function press(index, theme, size, portrait, extra) {
        const { a, b, topic, series } = library[index - 32],
            n = series - 80,
            pattern = a % 10,
            finish = Math.floor(a / 10);
        const [, award, head, script] = layouts[index],
            [, paper, ink, accent] = themes[theme];
        let [mw, mh] = sizes[size];
        if (portrait !== undefined && portrait !== mh > mw) [mw, mh] = [mh, mw];
        const W = 1200,
            H = (W * mh) / mw,
            S = Math.min(W, H),
            items = [];
        const art = (kind, x, y, w, h, c = ink, opts = {}) =>
            items.push(shape(kind, x * W, y * H, w * W, h * H, c, opts));
        const stamp = (k, x, y, d, c = accent, o) => art(k, x, y, (d * S) / W, (d * S) / H, c, o);
        const rect = (...args) => art('Rectangle', ...args);
        const line = (x, y, w, c = accent) => art('Line', x, y, w, 0.0018, c, { stroke: 1.35 });
        const word = (role, s, x, y, w, h, font = 'inter', color = ink, gap = 0, align = 'Center') =>
            items.push({ ...text(s, x * W, y * H, w * W, h * S, font, color, gap, align), role });
        const mark = (k) => elements[elementStart + k * 10000 + ((b * 50 + a + n * 977) % 10000)];
        const decoration = mark(6 + ((a + n) % 6)),
            band = mark(4 + ((b + n) % 2));
        if (finish < 4) art(mark(finish), 0.5, 0.5, 0.963, 0.951, ink, { secondary: accent });
        else {
            art('Frame', 0.5, 0.5, 0.94, 0.916, ink, { stroke: 4 });
            art('Frame', 0.5, 0.5, 0.925, 0.895, accent, { stroke: 1.7 });
            for (let x of [0.056, 0.944]) for (let y of [0.075, 0.925]) stamp('Diamond', x, y, 0.029);
        }
        const org = extra.org || 'THE AWARDS COUNCIL',
            title = extra.title || award;
        let center = 0.5,
            width = 0.734,
            align = ['Center', 'Left', 'Right', 'Center', 'Center'][n % 5],
            nameY = 0.565,
            subjectY = 0.392,
            headlineY = 0.308;
        const body = (role, s, y, h, font = 'inter', color = ink, gap = 0) =>
            word(role, s, center, y, width, h, font, color, gap, align);
        const issuer = (y, c = ink, x = center, w = width) =>
            word('issuer', org, x, y, w, 0.022, 'inter', c, 2.4);
        const column = pattern === 2 || pattern === 3;
        if (column) {
            const side = pattern === 2 ? 0.181 : 0.819;
            center = 1 - (0.5 + (side - 0.5) * 0.31);
            width = 0.525;
            rect(side, 0.5, 0.177, 0.77, ink);
            rect(side, 0.5, 0.158, 0.746, accent);
            rect(side, 0.5, 0.151, 0.74, ink);
            stamp(decoration, side, 0.25, 0.122, paper, { secondary: accent });
            for (const y of [0.385, 0.44, 0.5, 0.56, 0.615])
                stamp('Diamond', side, y, y === 0.5 ? 0.035 : 0.012);
            issuer(0.166);
            line(center, 0.221, width);
        } else if (pattern === 0) {
            stamp(decoration, 0.5, 0.142, 0.097, ink, { secondary: accent });
            for (const x of [0.288, 0.712]) line(x, 0.142, 0.264);
            issuer(0.222);
        } else if (pattern === 1) {
            rect(0.5, 0.168, 0.779, 0.111, ink);
            issuer(0.168, paper);
            for (const x of [0.151, 0.849]) stamp('Star', x, 0.168, 0.039);
        } else if (pattern === 4) {
            for (const side of [-1, 1]) {
                const x = 0.5 + side * 0.388;
                art('Pillar', x, 0.47, 0.044, 0.64, accent);
                stamp('Diamond', x, 0.137, 0.032, ink);
            }
            width = 0.644;
            issuer(0.153);
            art(band, 0.5, 0.216, 0.561, 0.026, accent, { secondary: ink });
        } else if (pattern === 5) {
            rect(0.5, 0.265, 0.771, 0.306, ink);
            issuer(0.165, paper);
            line(0.5, 0.213, 0.647, accent);
            subjectY = 0.384;
            headlineY = 0.29;
        } else if (pattern === 6) {
            const x = n % 2 ? 0.195 : 0.805;
            rect(x, 0.177, 0.13, 0.134, ink);
            stamp('Laurel', x, 0.177, 0.088, accent);
            stamp('Star', x, 0.177, 0.036, paper);
            issuer(0.155, ink, n % 2 ? 0.573 : 0.427, 0.534);
            line(n % 2 ? 0.573 : 0.427, 0.209, 0.535);
        } else if (pattern === 7) {
            issuer(0.156);
            for (const x of [0.24, 0.76]) line(x, 0.224, 0.22);
            stamp('Wings', 0.5, 0.224, 0.109, accent);
        } else if (pattern === 8) {
            rect(0.5, 0.13, 0.764, 0.018, ink);
            rect(0.5, 0.146, 0.764, 0.005, accent);
            issuer(0.206);
            align = 'Left';
        } else {
            rect(0.5, 0.17, 0.286, 0.134, ink);
            stamp(decoration, 0.5, 0.17, 0.112, paper, { secondary: accent });
            for (const x of [0.226, 0.774]) art(band, x, 0.17, 0.225, 0.023, accent, { secondary: ink });
            issuer(0.263);
            headlineY = 0.338;
            subjectY = 0.412;
        }
        const dark = pattern === 5;
        body('title', title, headlineY, 0.079, head, dark ? paper : ink);
        body('subject', topic.toUpperCase(), subjectY, 0.019, 'inter', dark ? paper : ink, 1.65);
        const x = center;
        if (n % 3 === 0) art('Divider', x, 0.447, width * 0.44, 0.015, accent);
        else if (n % 3 === 1) line(x, 0.447, width * 0.95);
        else {
            for (const s of [-1, 1]) line(x + s * width * 0.265, 0.447, width * 0.405);
            stamp('Diamond', x, 0.447, 0.021);
        }
        body(
            'caption',
            [
                'PRESENTED TO',
                'AWARDED TO',
                'WITH APPRECIATION TO',
                'IN RECOGNITION OF',
                'PRESENTED IN HONOR OF',
            ][Math.floor(n / 5)],
            0.488,
            0.016,
            'inter',
            ink,
            2,
        );
        body('name', '{{name}}', nameY, 0.089, script);
        body('course', '{{course}}', 0.667, 0.027, 'lora');
        if (pattern === 8) line(center, 0.708, width, ink);
        const mx = column ? (pattern === 2 ? 0.181 : 0.819) : center;
        if (extra.qr) items.push({ ...qr(mx * W, 0.799 * H, 0.131 * S), qrSolid: true });
        else {
            stamp(mark(6 + ((n + 1) % 6)), mx, 0.799, 0.149, accent, { secondary: column ? paper : ink });
            stamp('Oval', mx, 0.799, 0.079, column ? paper : ink);
            stamp(
                ['Star', 'Gem', 'Book', 'Trophy', 'Shutter'][n % 5],
                mx,
                0.799,
                0.045,
                column ? ink : paper,
            );
        }
        for (const dir of [-1, 1]) {
            const pos = x + dir * (column ? 0.14 : width * 0.346),
                span = column ? 0.213 : width * 0.285;
            word(dir < 0 ? 'date' : 'code', dir < 0 ? '{{date}}' : '{{code}}', pos, 0.782, span, 0.024);
            line(pos, 0.813, span, ink);
            word(
                'label',
                dir < 0 ? 'ISSUE DATE' : 'CERTIFICATE ID',
                pos,
                0.85,
                span,
                0.014,
                'inter',
                ink,
                1.5,
            );
        }
        return { index, theme, mw, mh, paper, items };
    }
    function imprint(index, theme, size, portrait, extra) {
        const { a, b, topic, series } = library[index - 32],
            v = series - 60;
        let [mw, mh] = sizes[size];
        if (portrait !== undefined && portrait !== mh > mw) [mw, mh] = [mh, mw];
        const [, title, heading, script] = layouts[index],
            [, paper, ink, accent] = themes[theme],
            W = 1200,
            H = (W * mh) / mw,
            S = Math.min(W, H),
            items = [];
        const art = (kind, x, y, w, h, c = ink, opts = {}) =>
            items.push(shape(kind, W * x, H * y, w * W, h * H, c, opts));
        const seal = (kind, x, y, d, c, opts = {}) => art(kind, x, y, (d * S) / W, (d * S) / H, c, opts);
        const label = (t, x, y, w, h, font = 'inter', c = ink, spacing = 0, align = 'Center') =>
            items.push(text(t, x * W, y * H, w * W, h * S, font, c, spacing, align));
        const line = (x, y, w, c = accent) => art('Rectangle', x, y, w, 0.002, c);
        const pick = (t, z = 0) =>
            elements[elementStart + t * 10000 + ((a * 313 + b * 83 + v * 73 + z) % 10000)];
        const band = pick((a % 2) + 4),
            stamp = pick(6 + (v % 4));
        const align = ['Center', 'Left', 'Right', 'Center', 'Center'][a % 5];
        const tone = a % 3 === 0 ? accent : ink;
        const org = extra.org || 'SOCIETY FOR EXCELLENCE';
        art(pick(a % 4), 0.5, 0.5, 0.966, 0.958, ink, { secondary: accent });
        if (a % 3 === 2) art('Frame', 0.5, 0.5, 0.88, 0.854, accent, { stroke: 1 });
        const main = (t, y, h, f = 'inter', c = ink, gap = 0) => label(t, 0.5, y, 0.722, h, f, c, gap, align);
        const body = v % 4;
        if (body === 0) {
            art('Rectangle', 0.5, 0.184, 0.72, 0.132, ink);
            label(org, 0.5, 0.156, 0.61, 0.015, 'inter', paper, 2);
            label(topic.toUpperCase(), 0.5, 0.203, 0.64, 0.03, 'inter', paper, 1.8);
            main(extra.title || title, 0.347, 0.088, heading);
            art(band, 0.5, 0.437, 0.56, 0.024, accent, { secondary: ink });
        } else if (body === 1) {
            seal(stamp, 0.5, 0.163, 0.11, tone, { secondary: accent });
            for (const s of [-1, 1]) {
                line(0.5 + 0.21 * s, 0.162, 0.257);
                seal('Diamond', 0.5 + s * 0.341, 0.162, 0.016, ink);
            }
            label(org, 0.5, 0.251, 0.68, 0.021, 'inter', ink, 2);
            main(extra.title || title, 0.339, 0.082, heading);
            main(topic.toUpperCase(), 0.425, 0.019, 'inter', ink, 2);
        } else if (body === 2) {
            const edge = a % 2 ? 0.21 : 0.79,
                x = a % 2 ? 0.586 : 0.414;
            art('Rectangle', edge, 0.278, 0.141, 0.288, ink);
            seal(stamp, edge, 0.234, 0.103, paper, { secondary: accent });
            seal('Diamond', edge, 0.356, 0.026, accent);
            label(org, x, 0.169, 0.51, 0.018, 'inter', ink, 2);
            label(extra.title || title, x, 0.283, 0.516, 0.081, heading);
            label(topic.toUpperCase(), x, 0.383, 0.518, 0.022, 'inter', ink, 1.5);
            line(0.5, 0.445, 0.726);
        } else {
            main(org, 0.151, 0.023, 'inter', ink, 2.4);
            art(band, 0.5, 0.212, 0.685, 0.026, accent, { secondary: ink });
            main(extra.title || title, 0.309, 0.092, heading);
            art('Rectangle', 0.5, 0.414, 0.609, 0.054, ink);
            label(topic.toUpperCase(), 0.5, 0.414, 0.558, 0.021, 'inter', paper, 2.5);
        }
        main(
            ['PRESENTED TO', 'WITH APPRECIATION TO', 'IN RECOGNITION OF', 'AWARDED TO', 'CONFERRED UPON'][
                Math.floor(v / 4)
            ],
            0.496,
            0.017,
            'inter',
            ink,
            2,
        );
        main('{{name}}', 0.584, 0.092, script);
        main('{{course}}', 0.68, 0.029, 'lora');
        const center = [0.5, 0.21, 0.79, 0.5, 0.5][Math.floor(v / 4)],
            columns = center === 0.5 ? [0.257, 0.743] : center < 0.5 ? [0.452, 0.731] : [0.269, 0.548];
        for (const [j, x] of columns.entries()) {
            label(j ? '{{code}}' : '{{date}}', x, 0.79, 0.21, 0.023);
            line(x, 0.817, 0.222, tone);
            label(j ? 'RECORD NUMBER' : 'DATE OF ISSUE', x, 0.851, 0.215, 0.015, 'inter', ink, 1.3);
        }
        if (extra.qr)
            items.push({
                ...qr(center * W, 0.809 * H, 0.133 * S),
                qrSolid:
                    paper === ink ||
                    paper.startsWith('#0') ||
                    paper.startsWith('#1') ||
                    paper.startsWith('#2') ||
                    paper.startsWith('#3'),
            });
        else {
            seal(pick(6 + (a % 4), 7), center, 0.812, 0.154, accent, { secondary: ink });
            seal('Oval', center, 0.812, 0.087, ink);
            seal('Star', center, 0.812, 0.054, paper);
        }
        return { index, theme, paper, mw, mh, items };
    }
    function atelier(index, theme, size, portrait, extra) {
        const { a, b, topic, series, icon } = library[index - 32],
            v = series - 40;
        const [, title, head, signature] = layouts[index],
            [, paper, ink, foil] = themes[theme];
        let [mw, mh] = sizes[size];
        if (portrait !== undefined && portrait !== mh > mw) [mw, mh] = [mh, mw];
        const W = 1200,
            H = (W * mh) / mw,
            S = Math.min(W, H),
            items = [];
        const art = (kind, x, y, w, h, c = foil, props = {}) =>
            items.push(shape(kind, x * W, y * H, w * W, h * H, c, props));
        const stamp = (k, x, y, d, c, props) => art(k, x, y, (d * S) / W, (d * S) / H, c, props);
        const rect = (...args) => art('Rectangle', ...args);
        const frame = (d, c, stroke) =>
            art('Frame', 0.5, 0.5, 1 - (2 * d * S) / W, 1 - (2 * d * S) / H, c, { stroke });
        const word = (copy, x, y, w, h, font = 'inter', c = ink, tracking = 0, align = 'Center') =>
            items.push(text(copy, x * W, y * H, w * W, h * S, font, c, tracking, align));
        const family = a % 5,
            trim = Math.floor(a / 5),
            detail = elements[10564 + ((a + 25 * b + 2500 * v) % 20000)];
        const accent = [foil, ink, foil, ink, ink][trim];
        if (family === 0) {
            frame(0.018, ink, 9);
            frame(0.032, foil, 1.8);
            frame(0.056, ink, 1);
            for (const y of [0.044, 0.956])
                art(['Braid', 'Diamond chain', 'Divider', 'Line', 'Wave'][trim], 0.5, y, 0.7, 0.009);
        } else if (family === 1) {
            for (const side of [0, 1]) {
                rect(side ? 0.969 : 0.031, 0.5, 0.062, 1, ink);
                for (let j = 0; j < 3; j++)
                    rect(side ? 0.936 - j * 0.006 : 0.064 + j * 0.006, 0.5, 0.002, 1, j === 1 ? ink : foil);
                for (let j = 0; j < 9; j++)
                    stamp(
                        ['Diamond', 'Star', 'Gem', 'Quatrefoil', 'Oval'][trim],
                        side ? 0.969 : 0.031,
                        (j + 0.5) / 9,
                        j % 2 ? 0.012 : 0.024,
                        foil,
                    );
            }
        } else if (family === 2) {
            for (const y of [0, 1]) {
                rect(0.5, y ? 0.968 : 0.032, 1, 0.064, ink);
                art(
                    ['Wave', 'Braid', 'Diamond chain', 'Divider', 'Line'][trim],
                    0.5,
                    y ? 0.969 : 0.031,
                    0.76,
                    0.017,
                    foil,
                );
                rect(0.5, y ? 0.929 : 0.071, 0.98, 0.003, foil);
            }
            frame(0.014, foil, 1.5);
        } else if (family === 3) {
            for (let i = 0; i < 5; i++) frame(0.019 + i * 0.007, i === 2 ? ink : foil, i === 2 ? 4 : 1);
            for (let s of [0.066, 0.934])
                art(['Branch', 'Pillar', 'Leaf', 'Filigree', 'Oak sprig'][trim], s, 0.5, 0.049, 0.48, foil, {
                    angle: s > 0.5 ? 180 : 0,
                });
        } else {
            for (let u of [0, 1])
                for (let j = 0; j < 5; j++)
                    rect(
                        u ? 0.956 + j * 0.008 : 0.044 - j * 0.008,
                        0.5,
                        0.005,
                        0.76 + j * 0.045,
                        j % 2 ? foil : ink,
                    );
            for (let y of [0.047, 0.953]) {
                rect(0.5, y, 0.66, 0.003, ink);
                stamp('Diamond', 0.5, y, 0.026, foil);
            }
        }
        for (let j = 0; j < 4; j++) {
            let x = j % 2 ? 0.916 : 0.084,
                y = j > 1 ? 0.913 : 0.087;
            if (trim === 0) stamp('Corner', x, y, 0.093, foil, { angle: [0, 90, 270, 180][j] });
            if (trim === 1)
                for (let r = 0; r < 3; r++)
                    stamp(
                        'Diamond',
                        x + (j % 2 ? -1 : 1) * 0.018 * r,
                        y,
                        0.025 - r * 0.006,
                        r % 2 ? ink : foil,
                    );
            if (trim === 2) {
                stamp('Seal', x, y, 0.056, foil);
                stamp('Star', x, y, 0.025, paper);
            }
            if (trim === 3) stamp(detail, x, y, 0.066, foil, { mono: true });
            if (trim === 4) stamp('Deco', x, y, 0.074, foil, { angle: [0, 90, 270, 180][j] });
        }
        const align = ['Center', 'Left', 'Center', 'Right'][v % 4],
            px = align === 'Left' ? 0.145 : align === 'Right' ? 0.855 : 0.5;
        const main = (s, y, h, font, c, tracking = 0) => word(s, 0.5, y, 0.718, h, font, c, tracking, align);
        const placement = Math.floor(v / 5);
        if (placement === 1) {
            // Split the title panel and the issuer's monogram with fine inset rules.
            rect(0.5, 0.242, 0.736, 0.227, ink);
            for (const y of [0.145, 0.34]) rect(0.5, y, 0.709, 0.0018, foil);
            const edge = align === 'Right' ? 0.778 : 0.222;
            stamp('Star ring', edge, 0.242, 0.128, foil);
            stamp(icon, edge, 0.242, 0.068, paper);
            const titleX = align === 'Right' ? 0.425 : 0.575;
            word(extra.org || 'THE AWARDS COUNCIL', titleX, 0.185, 0.512, 0.017, 'inter', paper, 2.2);
            word(extra.title || title, titleX, 0.262, 0.515, 0.069, head, paper);
            word(topic.toUpperCase(), 0.5, 0.418, 0.694, 0.023, 'inter', ink, 2.8);
            for (let s of [-1, 1]) rect(0.5 + s * 0.186, 0.466, 0.315, 0.002, foil);
            stamp('Quatrefoil', 0.5, 0.466, 0.03, foil);
            main('IN RECOGNITION OF', 0.513, 0.016, 'inter', ink, 2);
            main('{{name}}', 0.591, 0.085, signature, ink);
            main('{{course}}', 0.677, 0.028, 'lora', ink);
        } else if (placement === 2) {
            // Editorial folio with a separate vertical issue column.
            const left = align !== 'Right',
                col = left ? 0.208 : 0.792,
                body = left ? 0.604 : 0.396;
            rect(col, 0.5, 0.169, 0.735, ink);
            for (const s of [-1, 1]) rect(col + s * 0.073, 0.5, 0.0015, 0.71, foil);
            stamp('Engraving', col, 0.243, 0.118, foil);
            stamp('Oval', col, 0.243, 0.092, ink);
            stamp(icon, col, 0.243, 0.054, paper);
            for (const y of [0.376, 0.62]) {
                rect(col, y, 0.094, 0.002, foil);
                stamp('Diamond', col, y, 0.017, foil);
            }
            word('ISSUED ON', col, 0.445, 0.124, 0.014, 'inter', paper, 1.2);
            word('{{date}}', col, 0.499, 0.124, 0.024, 'inter', paper);
            word('{{code}}', col, 0.555, 0.122, 0.017, 'inter', paper, 1.1);
            if (extra.qr) items.push({ ...qr(col * W, H * 0.735, 0.118 * S), qrSolid: true });
            else {
                stamp('Star ring', col, 0.742, 0.106, foil);
                stamp('Star', col, 0.742, 0.052, paper);
            }
            const colText = (s, y, h, f = 'inter', space = 0) =>
                word(s, body, y, 0.504, h, f, ink, space, align);
            colText(extra.org || 'THE AWARDS COUNCIL', 0.177, 0.02, 'inter', 2.5);
            rect(body, 0.218, 0.512, 0.002, foil);
            colText(extra.title || title, 0.31, 0.084, head);
            colText(topic.toUpperCase(), 0.397, 0.024, 'inter', 1.4);
            colText('PRESENTED WITH HONOR TO', 0.493, 0.016, 'inter', 1.3);
            colText('{{name}}', 0.577, 0.084, signature);
            colText('{{course}}', 0.683, 0.028, 'lora');
            art('Divider', body, 0.778, 0.364, 0.018, foil);
            colText('AWARDS COMMITTEE', 0.839, 0.015, 'inter', 2.3);
            return { index, theme, paper, mw, mh, items };
        } else if (placement === 3) {
            // Symmetric crest, citation ribbon and a two-part name rule.
            const crest = 0.187;
            for (const side of [-1, 1]) {
                for (const [i, dy] of [-0.006, 0.006].entries())
                    rect(0.5 + side * 0.208, crest + dy, 0.277, i ? 0.002 : 0.004, i ? ink : foil);
                stamp('Diamond', 0.5 + side * 0.351, crest, 0.022, ink);
            }
            stamp('Sunburst', 0.5, crest, 0.134, foil);
            stamp('Oval', 0.5, crest, 0.103, ink);
            stamp(icon, 0.5, crest, 0.064, paper);
            word(extra.org || 'THE AWARDS COUNCIL', 0.5, 0.286, 0.65, 0.016, 'inter', ink, 3);
            word(extra.title || title, 0.5, 0.359, 0.69, 0.075, head);
            rect(0.5, 0.455, 0.51, 0.054, ink);
            for (const s of [-1, 1]) stamp('Diamond', 0.5 + s * 0.269, 0.455, 0.031, foil);
            word(topic.toUpperCase(), 0.5, 0.455, 0.473, 0.021, 'inter', paper, 2.4);
            word('PRESENTED TO', 0.5, 0.519, 0.54, 0.016, 'inter', ink, 2);
            word('{{name}}', 0.5, 0.59, 0.71, 0.085, signature);
            rect(0.5, 0.651, 0.45, 0.002, foil);
            word('{{course}}', 0.5, 0.684, 0.69, 0.025, 'lora');
        } else {
            const offset = ((b % 10) - 4.5) * 0.0015;
            if (v % 4 === 0 || v % 4 === 2) {
                stamp(icon, 0.5, 0.148, 0.079, foil);
                word(extra.org || 'THE AWARDS COUNCIL', 0.5, 0.218, 0.65, 0.019, 'inter', ink, 3);
            } else {
                stamp(icon, px === 0.145 ? 0.812 : 0.188, 0.183, 0.083, foil);
                word(
                    extra.org || 'THE AWARDS COUNCIL',
                    px === 0.145 ? 0.44 : 0.56,
                    0.172,
                    0.597,
                    0.024,
                    'inter',
                    ink,
                    2,
                    align,
                );
                rect(px === 0.145 ? 0.44 : 0.56, 0.22, 0.597, 0.003, foil);
            }
            main(extra.title || title, 0.312 + offset, 0.082, head, ink);
            main(topic.toUpperCase(), 0.389 + offset, 0.023, 'inter', ink, 2.1);
            if (v % 5 === 0) art('Divider', 0.5, 0.439, 0.41, 0.012);
            else if (v % 5 === 1) rect(0.5, 0.44, 0.72, 0.003);
            else if (v % 5 === 2) art('Diamond chain', 0.5, 0.44, 0.35, 0.01);
            else for (let s of [-1, 1]) rect(0.5 + s * 0.191, 0.44, 0.334, 0.002, accent);
            main(
                [
                    'PRESENTED TO',
                    'AWARDED TO',
                    'WITH GRATITUDE TO',
                    'IN RECOGNITION OF',
                    'PRESENTED WITH HONOR TO',
                ][v % 5],
                0.482,
                0.017,
                'inter',
                ink,
                2,
            );
            main('{{name}}', 0.56, 0.089, signature, ink);
            main('{{course}}', 0.652, 0.03, 'lora', ink);
        }
        for (const [x, t, cap] of [
            [0.26, '{{date}}', 'ISSUED ON'],
            [0.74, '{{code}}', 'CREDENTIAL ID'],
        ]) {
            word(t, x, 0.789, 0.219, 0.023);
            rect(x, 0.818, 0.213, 0.0018, accent);
            word(cap, x, 0.852, 0.22, 0.015, 'inter', ink, 1.6);
        }
        if (extra.qr) items.push(qr(0.5 * W, 0.809 * H, 0.14 * S));
        else {
            stamp(['Engraving', 'Seal', 'Star ring', 'Sunburst', 'Oval'][v % 5], 0.5, 0.808, 0.156, foil);
            stamp('Oval', 0.5, 0.808, 0.111, ink);
            stamp(detail, 0.5, 0.808, 0.078, paper, { mono: true });
        }
        return { index, theme, paper, mw, mh, items };
    }
    function collection(index, theme, size, portrait, extra) {
        const { a, b, icon, series, topic } = library[index - 32],
            [, label, head, script] = layouts[index];
        let [mw, mh] = sizes[size];
        if (portrait !== undefined && portrait !== mh > mw) [mw, mh] = [mh, mw];
        const [, paper, ink, gold] = themes[theme],
            W = 1200,
            H = (W * mh) / mw,
            S = Math.min(W, H),
            items = [];
        function art(kind, x, y, w, h, c = gold, extra = {}) {
            items.push(shape(kind, x * W, y * H, w * W, h * H, c, extra));
        }
        const rect = (...args) => art('Rectangle', ...args);
        const rule = (y, w = 0.72, x = 0.5, c = gold) => rect(x, y, w, 0.002, c);
        const box = (m, t, c = ink) => art('Frame', 0.5, 0.5, 1 - 2 * m, 1 - 2 * m, c, { stroke: t });
        const stamp = (k, x, y, d, c = gold) => art(k, x, y, (d * S) / W, (d * S) / H, c);
        const motif = elements[64 + ((b * 25 + a * 7) % 500)];
        let x = 0.5,
            width = 0.74,
            left = false;
        switch (a) {
            case 0:
                box(0.032, 4);
                box(0.045, 1, gold);
                for (let u of [0.09, 0.91]) for (let v of [0.11, 0.89]) stamp(motif, u, v, 0.062);
                break;
            case 1:
                rect(0.06, 0.5, 0.12, 1, ink);
                rect(0.125, 0.5, 0.01, 1);
                x = 0.56;
                left = true;
                break;
            case 2:
                for (let i = 0; i < 4; i++) box(0.026 + i * 0.01, 1 + i * 0.4, i % 2 ? ink : gold);
                break;
            case 3:
                for (let u of [0.05, 0.95]) art('Pillar', u, 0.5, 0.06, 0.9);
                rule(0.06);
                rule(0.94);
                break;
            case 4:
                rect(0.5, 0.028, 1, 0.056, ink);
                rect(0.5, 0.98, 1, 0.04);
                left = true;
                break;
            case 5:
                for (let u of [0.035, 0.965])
                    for (let i = 0; i < 6; i++)
                        rect(u, 0.5, (6 - i) * 0.01, 0.98 - i * 0.065, i % 2 ? ink : gold);
                break;
            case 6:
                box(0.05, 2);
                for (let u of [0.05, 0.95]) for (let v of [0.05, 0.95]) stamp('Diamond', u, v, 0.062);
                break;
            case 7:
                for (let i = 0; i < 9; i++)
                    for (let u of [0.055, 0.945]) stamp(motif, u, 0.1 + i * 0.1, 0.065, i % 2 ? ink : gold);
                break;
            case 8:
                rule(0.074, 0.86, 0.5, ink);
                rule(0.93, 0.86, 0.5, ink);
                left = true;
                width = 0.83;
                break;
            case 9:
                for (let u of [0.04, 0.96]) art('Wave', 0.5, u, 0.98, 0.055);
                break;
            case 10:
                box(0.04, 2);
                for (let i = 0; i < 15; i++) rect(0.053 + i * 0.012, 0.068, 0.005, 0.029, i % 3 ? ink : gold);
                left = true;
                break;
            case 11:
                for (let u of [0.045, 0.955])
                    for (let i = 0; i < 12; i++) rect(u, (i + 0.5) / 12, 0.076, 0.078, i % 3 ? gold : ink);
                break;
            case 12:
                rect(0.94, 0.5, 0.12, 1, ink);
                stamp(motif, 0.94, 0.14, 0.085);
                x = 0.44;
                left = true;
                break;
            case 13:
                for (let u of [0.08, 0.92])
                    art('Branch', u, 0.5, 0.085, 0.65, gold, { angle: u < 0.5 ? 0 : 180 });
                box(0.018, 1);
                break;
            case 14:
                for (let u of [0.065, 0.935]) for (let v of [0.1, 0.9]) stamp('Facets', u, v, 0.11);
                rule(0.05);
                rule(0.95);
                break;
            case 15:
                for (let u of [0.05, 0.95])
                    art('Arch 09', 0.5, u, 0.8, 0.07, gold, { angle: u > 0.5 ? 180 : 0 });
                break;
            case 16:
                box(0.03, 6);
                for (let v of [0.068, 0.932]) art('Diamond chain', 0.5, v, 0.42, 0.02);
                break;
            case 17:
                rect(0.5, 0.97, 1, 0.06, ink);
                rule(0.073, 0.82, 0.5);
                left = true;
                width = 0.81;
                break;
            case 18:
                for (let i = 0; i < 8; i++)
                    rect(0.015 + i * 0.012, 0.5, 0.006, 1 - i * 0.115, i % 2 ? ink : gold);
                x = 0.55;
                break;
            case 19:
                for (let v of [0.04, 0.96])
                    for (let i = 0; i < 3; i++)
                        rect(
                            0.5,
                            v + (v > 0.5 ? -1 : 1) * 0.014 * i,
                            0.98 - i * 0.22,
                            0.009,
                            i === 1 ? ink : gold,
                        );
                break;
            case 20:
                box(0.04, 1, gold);
                for (let u of [0.09, 0.91]) for (let v of [0.123, 0.877]) stamp('Filigree', u, v, 0.092);
                break;
            case 21:
                for (let u of [0.055, 0.945]) {
                    rect(u, 0.5, 0.003, 0.86, ink);
                    stamp('Gem', u, 0.5, 0.078);
                }
                break;
            case 22:
                for (let u of [0.03, 0.97])
                    for (let i = 0; i < 6; i++)
                        rect(u + (u > 0.5 ? -1 : 1) * i * 0.009, 0.5, 0.002, 0.86 + i * 0.023);
                left = true;
                break;
            case 23:
                for (let i = 0; i < 8; i++) art('Tile 0' + (i + 1), (i + 0.5) / 8, 0.045, 0.12, 0.075);
                rule(0.927, 0.88);
                break;
            case 24:
                rect(0.5, 0.5, 0.945, 0.945, ink);
                rect(0.5, 0.5, 0.925, 0.878, paper);
                box(0.048, 1, gold);
                break;
        }
        const L = x - width / 2,
            R = x + width / 2;
        const word = (
            t,
            y,
            h,
            font = 'inter',
            color = ink,
            space = 0,
            w = width,
            c = x,
            align = left ? 'Left' : 'Center',
        ) => items.push(text(t, c * W, y * H, w * W, h * S, font, color, space, align));
        if (series != null) {
            const measure = Math.min(width, 0.708),
                l = x - measure / 2,
                r = x + measure / 2,
                side = series % 3;
            const center = (txt, y, h, font = 'inter', c = ink, spacing = 0, w = measure, at = x) =>
                word(txt, y, h, font, c, spacing, w, at, 'Center');
            const labelText = extra.title || label;
            const subject = topic.toUpperCase();
            const issuer = extra.org || 'THE PHOTOGRAPHY INSTITUTE';
            const leftTitle = (t, y, d, font = 'inter', c = ink) =>
                word(t, y, d, font, c, 0, measure, x, 'Left');
            if (series >= 10) {
                const variant = series - 10;
                const mark =
                    series >= 20
                        ? elements[10564 + ((variant * 997 + b * 25 + a) % 20000)]
                        : elements[5564 + 500 * variant + 25 * b + a];
                if (series >= 20) {
                    const u = variant % 5;
                    for (const side of [-1, 1]) {
                        const at = x + side * measure * 0.446;
                        if (u === 0) stamp('Diamond', at, 0.704, 0.018);
                        if (u === 1) rule(0.705, 0.074, at, ink);
                        if (u === 2) stamp('Star', at, 0.701, 0.023);
                        if (u === 3) art('Line', at, 0.706, 0.065, 0.002);
                        if (u === 4) stamp('Gem', at, 0.704, 0.025);
                    }
                }
                const band = variant % 2 === 0;
                const edge = measure * 0.5,
                    ax = x - edge;
                const org = extra.org || 'THE PHOTOGRAPHY INSTITUTE';
                const align = variant % 3 === 0 ? 'Center' : variant % 3 === 1 ? 'Left' : 'Right';
                const lineText = (t, y, height, font = 'inter', c = ink, tracking = 0) =>
                    word(t, y, height, font, c, tracking, measure, x, align);
                if (band) {
                    rect(x, 0.164, measure, 0.082, ink);
                    center(org, 0.164, 0.022, 'inter', paper, 2, measure - 0.045);
                } else {
                    stamp(icon, ax + 0.04, 0.163, 0.071);
                    word(org, 0.163, 0.022, 'inter', ink, 2, measure - 0.12, x + 0.06, 'Right');
                    rule(0.22, measure, x, ink);
                }
                lineText(labelText, 0.303, 0.081, head);
                lineText(subject, 0.386, 0.022, 'inter', ink, 2);
                if (variant % 4 === 0) art('Diamond chain', x, 0.428, measure * 0.6, 0.012);
                else if (variant % 4 === 1) rule(0.43, measure, x);
                else if (variant % 4 === 2) {
                    for (const sign of [-1, 1]) rule(0.43, measure * 0.44, x + sign * measure * 0.28);
                    stamp('Diamond', x, 0.43, 0.018);
                } else art('Divider', x, 0.43, measure * 0.45, 0.014);
                lineText(
                    variant % 2 ? 'THIS AWARD IS PRESENTED TO' : 'IN RECOGNITION OF',
                    0.475,
                    0.016,
                    'inter',
                    ink,
                    2.4,
                );
                lineText('{{name}}', 0.555, 0.088, script);
                lineText('{{course}}', 0.653, 0.029, 'lora');
                const mx = variant % 3 === 0 ? x : variant % 3 === 1 ? x + edge - 0.068 : ax + 0.068;
                const labelX =
                    variant % 3 === 0
                        ? [x - 0.34 * measure, x + 0.34 * measure]
                        : variant % 3 === 1
                          ? [ax + 0.14 * measure, ax + 0.5 * measure]
                          : [x, x + 0.36 * measure];
                for (let v = 0; v < 2; v++) {
                    const c = labelX[v];
                    center(v ? '{{code}}' : '{{date}}', 0.813, 0.023, 'inter', ink, 0, 0.268 * measure, c);
                    center(
                        v ? 'CREDENTIAL NO.' : 'ISSUED ON',
                        0.749,
                        0.015,
                        'inter',
                        ink,
                        2,
                        0.268 * measure,
                        c,
                    );
                    rule(0.857, 0.26 * measure, c, ink);
                }
                if (extra.qr) items.push(qr(mx * W, 0.805 * H, 0.119 * S));
                else stamp(mark, mx, 0.805, 0.119);
                return { index, theme, paper, mw, mh, items };
            }
            if (side === 0) {
                stamp(icon, x, 0.153, 0.086);
                center(issuer, 0.23, 0.02, 'inter', ink, 2);
                center(labelText, 0.316, 0.079, head);
                center(subject, 0.397, 0.021, 'inter', ink, 2.4);
            } else if (side === 1) {
                stamp(icon, r - 0.047, 0.175, 0.088);
                word(issuer, 0.157, 0.021, 'inter', ink, 1.2, measure - 0.11, x - 0.055, 'Left');
                word(subject, 0.206, 0.018, 'inter', ink, 1.6, measure - 0.11, x - 0.055, 'Left');
                leftTitle(labelText, 0.315, 0.084, head);
                rule(0.401, measure, x);
            } else {
                center(issuer, 0.15, 0.022, 'inter', ink, 2.6);
                center(labelText, 0.246, 0.078, head);
                stamp(icon, x, 0.332, 0.058);
                for (const u of [-1, 1]) rule(0.332, measure * 0.36, x + u * measure * 0.296);
                center(subject, 0.408, 0.019, 'inter', ink, 3);
            }
            const shift = ((series % 5) - 2) * 0.006;
            const align = side === 1 ? 'Left' : 'Center';
            word(
                series % 2 ? 'AWARDED TO' : 'PRESENTED TO',
                0.466 + shift,
                0.017,
                'inter',
                ink,
                2.4,
                measure,
                x,
                align,
            );
            word('{{name}}', 0.552 + shift, 0.088, script, ink, 0, measure, x, align);
            word('{{course}}', 0.65 + shift, 0.027, 'lora', ink, 0, measure, x, align);
            const marker = elements[564 + series * 500 + ((b * 25 + a * 7) % 500)];
            if (series % 2 === 0) {
                for (const u of [-1, 1]) {
                    const c = x + u * measure * 0.339;
                    center(u < 0 ? '{{date}}' : '{{code}}', 0.778, 0.022, 'inter', ink, 0, measure * 0.27, c);
                    rule(0.809, measure * 0.27, c);
                    center(
                        u < 0 ? 'ISSUE DATE' : 'CERTIFICATE ID',
                        0.84,
                        0.014,
                        'inter',
                        ink,
                        1.7,
                        measure * 0.27,
                        c,
                    );
                }
            } else {
                rule(0.731, measure, x);
                for (const [i, t] of ['{{date}}', '{{code}}'].entries()) {
                    const c = l + measure * (0.15 + i * 0.339);
                    center(t, 0.788, 0.023, 'inter', ink, 0, measure * 0.29, c);
                    center(
                        i ? 'CREDENTIAL ID' : 'ISSUED ON',
                        0.837,
                        0.014,
                        'inter',
                        ink,
                        1.5,
                        measure * 0.29,
                        c,
                    );
                }
            }
            const mx = series % 2 === 0 ? x : r - 0.075;
            if (extra.qr) items.push(qr(mx * W, 0.805 * H, 0.118 * S));
            else stamp(marker, mx, 0.805, 0.112);
            return { index, theme, paper, mw, mh, items };
        }
        const variant = (a + b) % 4;
        stamp(icon, left ? R - 0.045 : x, 0.158, 0.089, variant === 1 ? ink : gold);
        word(
            extra.org || 'THE PHOTOGRAPHY INSTITUTE',
            left ? 0.155 : 0.24,
            0.022,
            'inter',
            ink,
            3,
            left ? width - 0.12 : width,
            left ? x - 0.06 : x,
        );
        word(extra.title || label, left ? 0.284 : 0.337, 0.085, head, ink, variant === 3 ? 1 : 0);
        if (variant === 0) rule(0.407, width, x);
        if (variant === 1) art('Divider', left ? L + 0.093 : x, 0.409, 0.186, 0.016);
        if (variant === 2) rule(0.414, 0.114, left ? L + 0.057 : x, ink);
        if (variant === 3) art('Diamond chain', left ? L + 0.12 : x, 0.411, 0.24, 0.014);
        word(
            ['PRESENTED TO', 'AWARDED TO', 'IN RECOGNITION OF', 'PROUDLY PRESENTED TO'][variant],
            0.464,
            0.018,
            'inter',
            ink,
            3,
        );
        word('{{name}}', 0.553, 0.094, script);
        word('{{course}}', 0.665, 0.032, 'lora');
        const q = width * 0.26;
        for (const [c, t, caption] of [
            [L + q / 2, '{{date}}', 'DATE OF ISSUE'],
            [R - q / 2, '{{code}}', 'CERTIFICATE ID'],
        ]) {
            word(t, 0.782, 0.023, 'inter', ink, 0, q, c, 'Center');
            rule(0.813, q, c);
            word(caption, 0.844, 0.015, 'inter', ink, 2, q, c, 'Center');
        }
        if (extra.qr) items.push(qr(x * W, 0.806 * H, 0.125 * S));
        else stamp(motif, x, 0.806, 0.122);
        return { index, theme, paper, mw, mh, items };
    }
    function make(
        index,
        theme = layouts[index][4],
        size = library[index - 32]?.size || (index === 15 || index >= 30 ? 'Badge' : 'A4'),
        portrait = index >= 32 ? undefined : index === 12 || index === 17,
        extra = {},
    ) {
        if (index >= pressStart) return press(index, theme, size, portrait, extra);
        if (index >= 110532) return imprint(index, theme, size, portrait, extra);
        if (index >= 60532) return atelier(index, theme, size, portrait, extra);
        if (index >= 32) return collection(index, theme, size, portrait, extra);
        const [, , head, script] = layouts[index],
            title = extra.title || layouts[index][1],
            [, paper, ink, gold] = themes[theme];
        let [mw, mh] = sizes[size] || [297, 210];
        if (portrait) [mw, mh] = [mh, mw];
        const W = 1200,
            H = (1200 * mh) / mw,
            S = Math.min(W, H),
            items = [],
            p = index % 4,
            modern = [1, 3, 6, 8, 9].includes(index);
        const art = (kind, x, y, w, h, color = gold, extra = {}) =>
            items.push(shape(kind, x * W, y * H, w * W, h * H, color, extra));
        const word = (txt, x, y, w, h, f = 'inter', color = ink, space = 0, left = false) =>
            items.push(
                text(
                    txt,
                    x * W,
                    y * H,
                    w * W,
                    Math.min(h * H, h * 1030),
                    f,
                    color,
                    space,
                    left ? 'Left' : 'Center',
                ),
            );
        const frame = (m, c, thick = 1) =>
            art('Frame', 0.5, 0.5, 1 - (2 * m * S) / W, 1 - (2 * m * S) / H, c, { stroke: thick });
        if (index >= 16) {
            const n = index - 16,
                icon = [
                    'Compass',
                    'Graduation cap',
                    'Trophy',
                    'Music',
                    'Nib',
                    'Shutter',
                    'Facets',
                    'Summit',
                    'Oak sprig',
                    'Filigree',
                    'Quatrefoil',
                    'Steps',
                    'Heart',
                    'Orbit',
                    'Lightning',
                    'Wings',
                ][n];
            const motif = (x, y, r, color = gold, kind = icon) =>
                items.push(shape(kind, x * W, y * H, r * S, r * S, color));
            const school = extra.org || 'THE PHOTOGRAPHY INSTITUTE';
            if (n >= 14) {
                art(n === 14 ? 'Hexagon' : 'Oval', 0.5, 0.5, 0.98, 0.98, ink);
                art(n === 14 ? 'Hexagon' : 'Oval', 0.5, 0.5, 0.932, 0.932, gold);
                art(n === 14 ? 'Hexagon' : 'Oval', 0.5, 0.5, 0.907, 0.907, paper);
                if (n === 15) motif(0.5, 0.5, 0.84, gold, 'Star ring');
                motif(0.5, 0.265, 0.15);
                word(title, 0.5, 0.413, 0.62, 0.092, head, ink, 4);
                word('{{name}}', 0.5, 0.53, 0.68, 0.061, script, ink);
                word('{{course}}', 0.5, 0.605, 0.55, 0.028, 'inter', ink);
                word('{{date}}', 0.5, 0.683, 0.4, 0.024, 'inter', gold, 2);
                art('Divider', 0.5, 0.742, 0.24, 0.017);
            } else if (n < 4 || n === 8 || n === 9) {
                if (n === 0 || n === 9) {
                    frame(0.038, ink, 3);
                    frame(0.052, gold, 1.3);
                    for (let x of [0.083, 0.917])
                        for (let y of [0.09, 0.91]) motif(x, y, 0.07, gold, n ? 'Quatrefoil' : 'Compass');
                } else if (n === 1) {
                    frame(0.036, gold, 2);
                    frame(0.06, ink, 5);
                    for (let y of [0.11, 0.89]) art('Diamond chain', 0.5, y, 0.34, 0.019);
                } else if (n === 8) {
                    for (let i = 0; i < 4; i++)
                        items.push(
                            shape(
                                'Oak sprig',
                                (i % 2 ? 0.89 : 0.11) * W,
                                (i < 2 ? 0.16 : 0.84) * H,
                                0.19 * S,
                                0.19 * S,
                                gold,
                                { angle: [0, 90, -90, 180][i] },
                            ),
                        );
                } else {
                    frame(0.047, gold, 2);
                    for (let x of [0.085, 0.915]) {
                        art('Rectangle', x, 0.5, 0.003, 0.74);
                        for (let y of [0.14, 0.86]) motif(x, y, 0.042, gold, 'Diamond');
                    }
                }
                motif(0.5, 0.17, n === 1 ? 0.1 : 0.145);
                word(school, 0.5, 0.282, 0.67, 0.02, 'inter', ink, 3.5);
                word(title, 0.5, 0.374, 0.77, 0.074, head, ink, n === 2 ? 4 : 0);
                word('P R E S E N T E D   T O', 0.5, 0.46, 0.57, 0.014, 'inter', gold);
                word('{{name}}', 0.5, 0.552, 0.72, 0.087, script, ink);
                word('{{course}}', 0.5, 0.657, 0.65, 0.031, 'lora', ink);
                art('Divider', 0.5, 0.718, 0.32, 0.014);
                word('{{date}}', 0.31, 0.797, 0.25, 0.022, 'inter', ink);
                word('ID  {{code}}', 0.69, 0.797, 0.25, 0.02, 'inter', ink, 1.5);
                word('DATE OF ISSUE', 0.31, 0.845, 0.26, 0.014, 'inter', gold, 2);
                word('CERTIFICATE NUMBER', 0.69, 0.845, 0.26, 0.014, 'inter', gold, 2);
            } else {
                const offset = n === 6 || n === 10 ? 0.27 : 0.092;
                if (n === 6 || n === 10) {
                    art('Rectangle', 0.1, 0.5, 0.2, 1, ink);
                    for (let i = 0; i < 5; i++)
                        motif(0.1, 0.15 + i * 0.175, 0.116, paper, i % 2 ? 'Diamond' : icon);
                }
                if (n === 4) {
                    art('Line', 0.5, 0.069, 0.84, 0.008, ink);
                    art('Line', 0.5, 0.084, 0.84, 0.002, ink);
                    art('Line', 0.5, 0.92, 0.84, 0.006, ink);
                }
                if (n === 5) {
                    art('Rectangle', 0.045, 0.5, 0.026, 0.86, gold);
                    art('Line', 0.5, 0.225, 0.81, 0.002, ink);
                }
                if (n === 7) {
                    art('Rectangle', 0.5, 0.87, 1, 0.26, ink);
                    motif(0.75, 0.417, 0.34, gold);
                }
                if (n === 11) {
                    art('Rectangle', 0.5, 0.038, 1, 0.076, ink);
                    art('Line', 0.5, 0.731, 0.82, 0.003);
                }
                if (n === 12 || n === 13) {
                    art('Rectangle', 0.5, 0.947, 1, 0.106, gold);
                    motif(0.814, 0.3, 0.19, gold);
                    motif(0.918, 0.156, 0.071, ink);
                } else if (n !== 6 && n !== 7 && n !== 10) motif(0.847, 0.15, 0.106);
                const span = (n === 7 ? 0.54 : n >= 12 ? 0.67 : 0.91) - offset;
                const label = (txt, y, height, font, color = ink, k = 0) =>
                    word(txt, offset + span / 2, y, span, height, font, color, k, true);
                label(school, 0.155, 0.02, 'inter', ink, 2.8);
                label(title, 0.32, 0.082, head);
                label('AWARDED TO', 0.445, 0.019, 'inter', gold, 3);
                label('{{name}}', 0.53, 0.078, script);
                label('{{course}}', 0.65, 0.031, 'lora');
                const fg = n === 7 ? paper : ink;
                word('{{date}}', offset + 0.12, 0.815, 0.24, 0.023, 'inter', fg, 0, true);
                word('ID  {{code}}', offset + 0.405, 0.815, 0.22, 0.019, 'inter', fg, 1, true);
                if (n === 10) motif(0.815, 0.815, 0.109, gold, 'Filigree');
                else items.push(qr(W * 0.834, H * 0.808, 0.129 * S));
            }
        } else if (index === 15) {
            art('Rosette', 0.5, 0.5, 0.98, 0.98, ink);
            art('Oval', 0.5, 0.5, 0.89, 0.89, gold);
            art('Oval', 0.5, 0.5, 0.85, 0.85, paper);
            art('Star ring', 0.5, 0.5, 0.795, 0.795);
            art('Crown', 0.5, 0.301, 0.19, 0.12, ink);
            word(title, 0.5, 0.43, 0.63, 0.069, head, ink, 3);
            word('{{name}}', 0.5, 0.535, 0.62, 0.079, script);
            word('{{course}}', 0.5, 0.626, 0.56, 0.034, 'inter', ink);
            word('{{date}}', 0.5, 0.69, 0.5, 0.028, 'inter', gold, 3);
        } else if (modern) {
            const bar = index === 1 || index === 8;
            if (bar) {
                art('Rectangle', 0.068, 0.5, 0.136, 1, ink);
                art('Rectangle', 0.142, 0.5, 0.012, 1);
                for (let i = 0; i < 6; i++)
                    art(
                        index === 1 ? 'Diamond' : 'Oval',
                        0.068,
                        0.145 + i * 0.142,
                        0.034,
                        (0.034 * W) / H,
                        gold,
                    );
            }
            if (index === 3) {
                frame(0.045, ink, 1);
                art('Line', 0.5, 0.21, 0.78, 0.002, ink);
                art('Camera', 0.835, 0.142, 0.085, 0.081, ink);
            }
            if (index === 6) {
                art('Rectangle', 0.5, 0.023, 1, 0.046);
                for (let i = 0; i < 3; i++)
                    art('Banner', 0.75 + i * 0.075, 0.12, 0.06, 0.18, i === 1 ? ink : gold);
            }
            if (index === 9) {
                art('Grid', 0.83, 0.165, 0.185, 0.155);
                art('Line', 0.5, 0.737, 0.81, 0.002, ink);
                art('Rectangle', 0.5, 0.987, 1, 0.026);
            }
            const x = bar ? 0.209 : 0.105,
                d = 0.902 - x;
            word(
                extra.org || 'THE PHOTOGRAPHY INSTITUTE',
                x + d * 0.38,
                0.14,
                d * 0.76,
                0.023,
                'inter',
                ink,
                3,
                true,
            );
            word(title, x + d / 2, 0.315, d, 0.085, head, ink, 0, true);
            word('Presented to', x + 0.21, 0.438, 0.42, 0.026, 'inter', gold, 0, true);
            word('{{name}}', x + d / 2, 0.527, d, 0.086, script, ink, 0, true);
            word('{{course}}', x + d / 2, 0.65, d, 0.036, 'inter', ink, 0, true);
            word('{{date}}', x + 0.12, 0.836, 0.24, 0.024, 'inter', ink, 0, true);
            word('DATE OF ISSUE', x + 0.12, 0.885, 0.24, 0.016, 'inter', gold, 2, true);
            word('Program Director', x + 0.386, 0.836, 0.25, 0.027, 'cormorant-garamond', ink, 0, true);
            word('AUTHORIZED BY', x + 0.386, 0.885, 0.25, 0.016, 'inter', gold, 2, true);
            word('ID  {{code}}', 0.814, 0.93, 0.23, 0.016, 'inter', ink, 1);
            items.push(qr(W * 0.815, H * 0.822, 0.144 * S));
        } else {
            frame(0.033, index === 14 ? gold : ink, index === 0 ? 5 : 3);
            frame(0.048, gold, 1.8);
            if ([2, 4, 7, 10, 12].includes(index)) frame(0.067, gold);
            if (index === 2 || index === 7) {
                for (let y of [0.056, 0.944]) art('Braid', 0.5, y, 0.735, 0.013, gold);
            }
            for (let i = 0; i < 4; i++) {
                const right = i % 2,
                    bottom = i > 1;
                items.push(
                    shape(
                        index === 14 ? 'Star' : index === 10 ? 'Deco' : 'Corner',
                        right ? W - 0.096 * S : 0.096 * S,
                        bottom ? H - 0.096 * S : 0.096 * S,
                        0.115 * S,
                        0.115 * S,
                        gold,
                        { angle: [0, 90, 270, 180][i] },
                    ),
                );
            }
            if (index === 5 || index === 13)
                for (let i = 0; i < 2; i++)
                    art('Branch', i ? 0.91 : 0.09, 0.5, 0.085, 0.47, gold, { angle: i ? 180 : 0 });
            const motif = [
                'Laurel',
                'Book',
                'Crown',
                'Camera',
                'Sunburst',
                'Leaf',
                'Star',
                'Book',
                'Orbit',
                'Grid',
                'Deco',
                'Flourish',
                'Book',
                'Leaf',
                'Star',
                'Seal',
            ][index];
            items.push(shape(motif, W * 0.5, H * 0.143, 0.133 * S, 0.099 * S, gold));
            word(extra.org || 'THE PHOTOGRAPHY INSTITUTE', 0.5, 0.225, 0.76, 0.023, 'inter', ink, 3.7);
            word(
                title,
                0.5,
                0.338,
                index === 5 || index === 13 ? 0.71 : 0.815,
                0.09,
                head,
                ink,
                index === 0 ? 1 : 0,
            );
            art(index === 11 ? 'Flourish' : 'Divider', 0.5, 0.416, 0.29, 0.018);
            word('THIS CERTIFICATE IS PRESENTED TO', 0.5, 0.47, 0.7, 0.018, 'inter', gold, 2.8);
            word('{{name}}', 0.5, 0.567, index === 5 || index === 13 ? 0.7 : 0.745, 0.096, script, ink);
            word('{{course}}', 0.5, 0.674, 0.69, 0.032, 'lora', ink);
            const y = 0.818;
            art('Line', 0.247, y, 0.215, 0.0016, ink);
            art('Line', 0.753, y, 0.215, 0.0016, ink);
            word('{{date}}', 0.247, 0.786, 0.235, 0.023, 'inter', ink);
            word('DATE OF ISSUE', 0.247, 0.852, 0.24, 0.016, 'inter', ink, 2);
            word('Program Director', 0.753, 0.78, 0.236, 0.034, 'cormorant-garamond', ink);
            word('AUTHORIZED BY', 0.753, 0.852, 0.24, 0.016, 'inter', ink, 2);
            items.push(
                shape(
                    index === 4 || index === 10 || index === 2 ? 'Engraving' : 'Seal',
                    0.5 * W,
                    0.806 * H,
                    0.155 * S,
                    0.155 * S,
                    gold,
                ),
            );
            items.push(shape('Star', 0.5 * W, 0.806 * H, 0.052 * S, 0.052 * S, gold));
            word('ID  {{code}}', 0.5, 0.909, 0.42, 0.015, 'inter', ink, 1.5);
        }
        return { index, theme, paper, mw, mh, items };
    }
    const science = typeof certificateScience === 'undefined' ? [] : certificateScience;
    const contours = [
        'Round',
        'Square',
        'Diamond',
        'Pentagon',
        'Hexagon',
        'Octagon',
        'Decagon',
        'Dodecagon',
        'Eight point',
        'Twelve point',
        'Sixteen point',
        'Twenty point',
        'Scallop',
        'Sunray',
    ];
    const scienceStyles = [
        'Plain',
        ...['rim', 'double', 'pins', 'ticks', 'compass', 'halo', 'quarters'].flatMap((detail) =>
            contours.map((name) => name + ' ' + detail),
        ),
    ];
    const scienceTypes = [...new Set(science.map((s) => s.subject))];
    // Append only, preserving element indices stored in earlier favorites and drafts.
    for (const [style, finish] of scienceStyles.entries()) {
        for (const entry of science) {
            const kind = entry.title + ' · ' + finish;
            elements.push(kind);
            ornaments.set(kind, { k: entry.subject, science: entry, finish: style });
        }
    }
    return {
        science,
        scienceTypes,
        scienceStyles,
        symbols: folio_symbols,
        seriesNames,
        subjects,
        awards,
        library,
        occasions,
        sets,
        ornaments,
        families,
        themes,
        layouts,
        elements,
        sizes,
        shape,
        text,
        qr,
        make,
    };
})();
