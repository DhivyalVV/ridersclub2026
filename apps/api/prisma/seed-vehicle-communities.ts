import {
  CommunityMemberRole,
  CommunityMembershipStatus,
  CommunityVisibility,
  DirectMessagePrivacy,
  PrismaClient,
  UserRole,
} from '@prisma/client';

const BIKE_AND_SCOOTER_BRANDS: Array<{ brand: string; models: string[] }> = [
  {
    brand: 'Suzuki',
    models: [
      'Vstrom 250',
      'Vstrom 650',
      'Vstrom 800 DE',
      'Hayabusa',
      'Gixxer SF 250',
      'Gixxer 250',
      'Gixxer SF 150',
      'Gixxer 150',
      'GSX-8R',
      'Katana',
      'Burgman Street',
      'Burgman Street EX',
      'Access 125',
      'Avenis 125',
    ],
  },
  {
    brand: 'Royal Enfield',
    models: [
      'Himalayan 450',
      'Himalayan 411',
      'Scram 411',
      'Guerrilla 450',
      'Interceptor 650',
      'Continental GT 650',
      'Super Meteor 650',
      'Shotgun 650',
      'Bear 650',
      'Classic 350',
      'Bullet 350',
      'Meteor 350',
      'Hunter 350',
    ],
  },
  {
    brand: 'Triumph',
    models: [
      'Speed 400',
      'Scrambler 400 X',
      'Tiger 900 Rally Pro',
      'Tiger 900 GT',
      'Tiger Sport 660',
      'Street Triple 765',
      'Trident 660',
      'Bonneville T100',
      'Bonneville T120',
      'Speed Twin 900',
      'Speed Twin 1200',
      'Rocket 3',
    ],
  },
  {
    brand: 'KTM',
    models: [
      '390 Adventure',
      '250 Adventure',
      '890 Adventure R',
      '1290 Super Adventure',
      '390 Duke',
      '250 Duke',
      '200 Duke',
      '125 Duke',
      'RC 390',
      'RC 200',
    ],
  },
  {
    brand: 'Honda',
    models: [
      'Hness CB350',
      'CB350RS',
      'CB300R',
      'CB300F',
      'NX500',
      'CB500X',
      'Transalp XL750',
      'Africa Twin',
      'CBR650R',
      'CB650R',
      'Hornet 2.0',
      'Activa 6G',
      'Activa 125',
      'Dio',
      'Dio 125',
    ],
  },
  {
    brand: 'Kawasaki',
    models: [
      'Versys 650',
      'Versys 1000',
      'Ninja 300',
      'Ninja 400',
      'Ninja 500',
      'Ninja 650',
      'Ninja ZX-6R',
      'Ninja ZX-10R',
      'Z650',
      'Z900',
      'W175',
      'KLX 230',
    ],
  },
  {
    brand: 'Yamaha',
    models: [
      'R15 V4',
      'R15M',
      'MT-15',
      'R3',
      'MT-03',
      'FZ25',
      'FZ-X',
      'Tenere 700',
      'Aerox 155',
      'RayZR 125',
      'Fascino 125',
    ],
  },
  {
    brand: 'BMW',
    models: [
      'G 310 GS',
      'G 310 R',
      'G 310 RR',
      'F 850 GS',
      'F 900 GS',
      'R 1250 GS',
      'R 1300 GS',
      'S 1000 RR',
      'C 400 GT',
      'CE 04',
    ],
  },
  {
    brand: 'Bajaj',
    models: [
      'Dominar 400',
      'Dominar 250',
      'Pulsar NS400Z',
      'Pulsar N250',
      'Pulsar RS200',
      'Pulsar NS200',
      'Avenger 220',
      'Chetak Electric',
    ],
  },
  {
    brand: 'TVS',
    models: [
      'Apache RR 310',
      'Apache RTR 310',
      'Apache RTR 200 4V',
      'Apache RTR 160 4V',
      'Ronin',
      'Ntorq 125',
      'Jupiter 110',
      'Jupiter 125',
      'iQube Electric',
    ],
  },
  {
    brand: 'Hero',
    models: [
      'XPulse 200 4V',
      'XPulse 200T',
      'Mavrick 440',
      'Karizma XMR',
      'Xtreme 160R',
      'Destini 125',
      'Xoom 110',
      'Pleasure Plus',
      'Vida V1',
    ],
  },
  {
    brand: 'Ather',
    models: ['450X', '450S', '450 Apex', 'Rizta'],
  },
  {
    brand: 'Ola Electric',
    models: ['S1 Pro', 'S1 Air', 'S1 X'],
  },
  {
    brand: 'Vespa',
    models: ['VXL 125', 'VXL 150', 'SXL 125', 'SXL 150', 'ZX 125'],
  },
  {
    brand: 'Aprilia',
    models: [
      'RS 457',
      'Tuono 457',
      'Tuareg 660',
      'RS 660',
      'RSV4',
      'SR 160',
      'SXR 160',
    ],
  },
  {
    brand: 'Ducati',
    models: [
      'Multistrada V2',
      'Multistrada V4',
      'Scrambler Icon',
      'Monster',
      'Panigale V2',
      'Panigale V4',
      'DesertX',
    ],
  },
  {
    brand: 'Harley-Davidson',
    models: [
      'X440',
      'Nightster',
      'Sportster S',
      'Pan America 1250',
      'Fat Boy',
      'Street Glide',
    ],
  },
  {
    brand: 'Jawa & Yezdi',
    models: [
      'Jawa 42',
      'Jawa 42 Bobber',
      'Jawa Perak',
      'Yezdi Adventure',
      'Yezdi Scrambler',
      'Yezdi Roadster',
    ],
  },
];

const CAR_BRANDS: Array<{ brand: string; models: string[] }> = [
  {
    brand: 'Maruti Suzuki',
    models: [
      'Jimny',
      'Swift',
      'Baleno',
      'Fronx',
      'Brezza',
      'Grand Vitara',
      'Ertiga',
      'XL6',
      'Ciaz',
      'Dzire',
      'Ignis',
    ],
  },
  {
    brand: 'Hyundai',
    models: [
      'i20',
      'i20 N Line',
      'Creta',
      'Creta N Line',
      'Venue',
      'Verna',
      'Exter',
      'Alcazar',
      'Tucson',
      'Ioniq 5',
    ],
  },
  {
    brand: 'Tata',
    models: [
      'Nexon',
      'Nexon EV',
      'Punch',
      'Punch EV',
      'Altroz',
      'Altroz Racer',
      'Harrier',
      'Safari',
      'Curvv',
      'Tiago',
    ],
  },
  {
    brand: 'Mahindra',
    models: [
      'Thar',
      'Thar Roxx',
      'Scorpio-N',
      'Scorpio Classic',
      'XUV700',
      'XUV 3XO',
      'XUV400 EV',
      'Bolero',
    ],
  },
  {
    brand: 'Toyota',
    models: [
      'Fortuner',
      'Hilux',
      'Innova Crysta',
      'Innova Hycross',
      'Urban Cruiser Hyryder',
      'Glanza',
      'Camry',
      'Land Cruiser',
    ],
  },
  {
    brand: 'Honda',
    models: ['City', 'Elevate', 'Amaze', 'Civic'],
  },
  {
    brand: 'Kia',
    models: ['Seltos', 'Sonet', 'Carens', 'Syros', 'EV6'],
  },
  {
    brand: 'Skoda',
    models: ['Octavia', 'Kushaq', 'Slavia', 'Kodiaq', 'Superb'],
  },
  {
    brand: 'Volkswagen',
    models: ['Virtus', 'Taigun', 'Tiguan', 'Golf GTI', 'Polo'],
  },
  {
    brand: 'MG',
    models: ['Hector', 'Astor', 'Windsor EV', 'ZS EV', 'Comet EV', 'Gloster'],
  },
  {
    brand: 'Jeep',
    models: ['Compass', 'Meridian', 'Wrangler'],
  },
  {
    brand: 'BMW',
    models: ['3 Series', '5 Series', 'X1', 'X3', 'X5', 'M340i'],
  },
  {
    brand: 'Mercedes-Benz',
    models: ['A-Class', 'C-Class', 'E-Class', 'GLA', 'GLC', 'GLE'],
  },
  {
    brand: 'Audi',
    models: ['A4', 'A6', 'Q3', 'Q5', 'Q7'],
  },
];

function toSlug(brand: string, model: string): string {
  return `${brand}-${model}`
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

async function upsertVehicleCommunities(
  prisma: PrismaClient,
  founderId: string,
  entries: Array<{ brand: string; models: string[] }>,
  categoryLabel: string,
): Promise<number> {
  let count = 0;
  for (const { brand, models } of entries) {
    for (const model of models) {
      const name = `${brand} - ${model}`;
      const slug = toSlug(brand, model);
      const description = `Official public ${categoryLabel} group for ${brand} ${model} owners and enthusiasts. Share ownership logs, maintenance tips, mods, and group drives/rides.`;

      await prisma.community.upsert({
        where: { slug },
        update: {
          name,
          visibility: CommunityVisibility.PUBLIC,
        },
        create: {
          founderId,
          slug,
          name,
          description,
          visibility: CommunityVisibility.PUBLIC,
          members: {
            create: [
              {
                userId: founderId,
                role: CommunityMemberRole.FOUNDER,
                status: CommunityMembershipStatus.APPROVED,
              },
            ],
          },
        },
      });
      count += 1;
    }
  }
  return count;
}

async function main() {
  const prisma = new PrismaClient();

  try {
    const founder = await prisma.user.upsert({
      where: { email: 'meera.torques@ridersclub.example' },
      update: {},
      create: {
        email: 'meera.torques@ridersclub.example',
        role: UserRole.ADMIN,
        allowDirectMessages: DirectMessagePrivacy.EVERYONE,
        profile: {
          create: {
            username: 'meera_torques',
            displayName: 'Meera Krishnan',
            bio: 'Automotive engineer & track-day coach',
            city: 'Chennai',
          },
        },
      },
    });

    const bikeAndScooterCount = await upsertVehicleCommunities(
      prisma,
      founder.id,
      BIKE_AND_SCOOTER_BRANDS,
      'bike & scooter',
    );
    const carCount = await upsertVehicleCommunities(
      prisma,
      founder.id,
      CAR_BRANDS,
      'car',
    );

    console.log(
      `Seeded ${bikeAndScooterCount} bike/scooter communities and ${carCount} car communities (total: ${bikeAndScooterCount + carCount}).`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error('Failed to seed vehicle communities:', error);
  process.exit(1);
});
