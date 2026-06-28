export const courses = [
  {
    id: 'python-basics',
    title: 'Python Basics',
    description: 'Variables, loops, functions — the foundation',
    icon: '🐍',
  },
  {
    id: 'ai-ml-foundations',
    title: 'AI/ML Foundations',
    description: 'numpy, pandas, and your first ML model',
    icon: '🤖',
  },
]

export const lessons = {
  'py-1': {
    id: 'py-1',
    courseId: 'python-basics',
    unitTitle: 'Variables & Data Types',
    title: 'What is a variable?',
    cards: [
      {
        type: 'theory',
        title: 'Variables store data',
        body: 'A variable is a name that points to a value. Think of it as a labeled box where you store information you want to use later.',
        example: `name = "Vedant"\nage = 21\nis_student = True`,
      },
      {
        type: 'theory',
        title: 'Python has types',
        body: 'Every value has a type. A string is text, an int is a whole number, a float is a decimal, a bool is True/False.',
        example: `print(type("hello"))   # str\nprint(type(42))        # int\nprint(type(3.14))      # float`,
      },
      {
        type: 'code',
        title: 'Fill in the blank',
        instruction: 'Create a variable called age and set it to 21, then print it.',
        starterCode: `age = ___\nprint(age)`,
        expectedOutput: '21',
      },
      {
        type: 'quiz',
        question: 'What will print(type(5.5)) output?',
        options: ['int', 'float', 'str', 'bool'],
        correctIndex: 1,
      },
    ],
  },
  'py-2': {
    id: 'py-2',
    courseId: 'python-basics',
    unitTitle: 'Variables & Data Types',
    title: 'Strings and numbers',
    cards: [
      {
        type: 'theory',
        title: 'Combining strings',
        body: 'Use + to join strings together, or f-strings for cleaner formatting.',
        example: `name = "Vedant"\ngreeting = f"Hello, {name}!"\nprint(greeting)`,
      },
      {
        type: 'code',
        title: 'Try it',
        instruction: 'Create a variable city set to "Pune", then print "I live in Pune" using an f-string.',
        starterCode: `city = "Pune"\nprint(f"___")`,
        expectedOutput: 'I live in Pune',
      },
      {
        type: 'quiz',
        question: 'What does f"{2+2}" evaluate to?',
        options: ['"2+2"', '"4"', 'Error', '4'],
        correctIndex: 1,
      },
    ],
  },
  'py-3': {
    id: 'py-3',
    courseId: 'python-basics',
    unitTitle: 'Control Flow',
    title: 'If statements',
    cards: [
      {
        type: 'theory',
        title: 'Making decisions',
        body: 'if/else lets your code make decisions based on conditions.',
        example: `age = 20\nif age >= 18:\n    print("Adult")\nelse:\n    print("Minor")`,
      },
      {
        type: 'code',
        title: 'Try it',
        instruction: 'Write an if statement: if x is greater than 10, print "Big", else print "Small". x is already 15.',
        starterCode: `x = 15\nif x ___ 10:\n    print("Big")\nelse:\n    print("Small")`,
        expectedOutput: 'Big',
      },
      {
        type: 'quiz',
        question: 'Which symbol checks "not equal to" in Python?',
        options: ['<>', '!=', '=/=', 'not=='],
        correctIndex: 1,
      },
    ],
  },
}

export const courseUnits = {
  'python-basics': [
    { unitTitle: 'Variables & Data Types', lessonIds: ['py-1', 'py-2'] },
    { unitTitle: 'Control Flow', lessonIds: ['py-3'] },
  ],
}
