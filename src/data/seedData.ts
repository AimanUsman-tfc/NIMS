import type { Question, TestRoom } from '../types';

export const COOLDOWN_MS = 60 * 60 * 1000; // 60 minutes

export const INITIAL_TEST_ROOMS: TestRoom[] = [
  {
    id: 'room-db-01',
    testId: 'BSIT-DB-01',
    testPassword: 'NIMS#DB2026',
    topic: 'Database Systems',
    questionsPerStudent: 5,
    durationMinutes: 5,
    passingPercentage: 80,
    ownerName: 'NIMS Faculty',
    createdAt: Date.now()
  },
  {
    id: 'room-oop-01',
    testId: 'BSIT-OOP-01',
    testPassword: 'NIMS#OOP2026',
    topic: 'Object-Oriented Programming',
    questionsPerStudent: 5,
    durationMinutes: 5,
    passingPercentage: 80,
    ownerName: 'NIMS Faculty',
    createdAt: Date.now() - 1000
  }
];

export const INITIAL_QUESTIONS: Question[] = [
  // Topic 1: Database Systems
  {
    id: 'db-1',
    topic: 'Database Systems',
    question: 'Which normal form eliminates transitive functional dependencies?',
    options: [
      'First Normal Form (1NF)',
      'Second Normal Form (2NF)',
      'Third Normal Form (3NF)',
      'Boyce-Codd Normal Form (BCNF)'
    ],
    correctIndex: 2,
    ownerName: 'NIMS Faculty'
  },
  {
    id: 'db-2',
    topic: 'Database Systems',
    question:
      'Which SQL command removes all records from a table without logging individual row deletions?',
    options: ['DELETE', 'DROP', 'TRUNCATE', 'REMOVE'],
    correctIndex: 2,
    ownerName: 'NIMS Faculty'
  },
  {
    id: 'db-3',
    topic: 'Database Systems',
    question: 'What does the "I" in ACID properties of database transactions stand for?',
    options: ['Integrity', 'Isolation', 'Indexing', 'Immutability'],
    correctIndex: 1,
    ownerName: 'NIMS Faculty'
  },
  {
    id: 'db-4',
    topic: 'Database Systems',
    question:
      'Which key uniquely identifies each tuple in a relation and cannot contain NULL values?',
    options: ['Foreign Key', 'Candidate Key', 'Primary Key', 'Alternate Key'],
    correctIndex: 2,
    ownerName: 'NIMS Faculty'
  },
  {
    id: 'db-5',
    topic: 'Database Systems',
    question:
      'Which type of JOIN returns all rows from the left table and matched rows from the right table?',
    options: ['INNER JOIN', 'LEFT OUTER JOIN', 'RIGHT OUTER JOIN', 'CROSS JOIN'],
    correctIndex: 1,
    ownerName: 'NIMS Faculty'
  },
  {
    id: 'db-6',
    topic: 'Database Systems',
    question: 'An Entity-Relationship (ER) diagram represents which level of database schema?',
    options: ['Physical Schema', 'Conceptual Schema', 'Internal Schema', 'Storage Schema'],
    correctIndex: 1,
    ownerName: 'NIMS Faculty'
  },

  // Topic 2: Object-Oriented Programming
  {
    id: 'oop-1',
    topic: 'Object-Oriented Programming',
    question:
      'Which OOP principle allows a subclass to provide a specific implementation of a method already defined in its superclass?',
    options: ['Method Overloading', 'Method Overriding', 'Encapsulation', 'Data Abstraction'],
    correctIndex: 1,
    ownerName: 'NIMS Faculty'
  },
  {
    id: 'oop-2',
    topic: 'Object-Oriented Programming',
    question: 'Binding data and the methods that manipulate that data into a single unit is known as:',
    options: ['Polymorphism', 'Inheritance', 'Encapsulation', 'Association'],
    correctIndex: 2,
    ownerName: 'NIMS Faculty'
  },
  {
    id: 'oop-3',
    topic: 'Object-Oriented Programming',
    question:
      'Which type of constructor is called when a new object is initialized from an existing object of the same class?',
    options: [
      'Default Constructor',
      'Parameterized Constructor',
      'Copy Constructor',
      'Static Constructor'
    ],
    correctIndex: 2,
    ownerName: 'NIMS Faculty'
  },
  {
    id: 'oop-4',
    topic: 'Object-Oriented Programming',
    question:
      'In C++ and Java, a class that cannot be instantiated directly and is meant to be inherited is called:',
    options: ['Final Class', 'Static Class', 'Abstract Class', 'Friend Class'],
    correctIndex: 2,
    ownerName: 'NIMS Faculty'
  },
  {
    id: 'oop-5',
    topic: 'Object-Oriented Programming',
    question: 'Runtime polymorphism is typically achieved through:',
    options: [
      'Function Overloading',
      'Operator Overloading',
      'Virtual Functions / Dynamic Dispatch',
      'Templates'
    ],
    correctIndex: 2,
    ownerName: 'NIMS Faculty'
  },
  {
    id: 'oop-6',
    topic: 'Object-Oriented Programming',
    question: 'Which access modifier restricts member access strictly within the same class?',
    options: ['public', 'protected', 'private', 'internal'],
    correctIndex: 2,
    ownerName: 'NIMS Faculty'
  },

  // Topic 3: Computer Networks
  {
    id: 'cn-1',
    topic: 'Computer Networks',
    question:
      'Which layer of the OSI model is responsible for logical addressing and routing packets across networks?',
    options: ['Data Link Layer', 'Network Layer', 'Transport Layer', 'Session Layer'],
    correctIndex: 1,
    ownerName: 'NIMS Faculty'
  },
  {
    id: 'cn-2',
    topic: 'Computer Networks',
    question:
      'Which protocol is connection-oriented and guarantees reliable, ordered delivery of data packets?',
    options: ['UDP', 'IP', 'TCP', 'ICMP'],
    correctIndex: 2,
    ownerName: 'NIMS Faculty'
  },
  {
    id: 'cn-3',
    topic: 'Computer Networks',
    question: 'What is the default subnet mask for a Class C IPv4 address?',
    options: ['255.0.0.0', '255.255.0.0', '255.255.255.0', '255.255.255.255'],
    correctIndex: 2,
    ownerName: 'NIMS Faculty'
  },
  {
    id: 'cn-4',
    topic: 'Computer Networks',
    question: 'Which protocol translates human-readable domain names into IP addresses?',
    options: ['DHCP', 'ARP', 'DNS', 'SNMP'],
    correctIndex: 2,
    ownerName: 'NIMS Faculty'
  },
  {
    id: 'cn-5',
    topic: 'Computer Networks',
    question: 'A MAC address is how many bits long?',
    options: ['32 bits', '48 bits', '64 bits', '128 bits'],
    correctIndex: 1,
    ownerName: 'NIMS Faculty'
  },
  {
    id: 'cn-6',
    topic: 'Computer Networks',
    question: 'Which port number is standard for HTTPS traffic?',
    options: ['80', '21', '22', '443'],
    correctIndex: 3,
    ownerName: 'NIMS Faculty'
  }
];
