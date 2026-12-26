export interface Example { slug: string; title: string; trap: string; code: string }

/** `trap` is the thing people get wrong about each one. */
export const EXAMPLES: Example[] = [
  {
    slug: 'two-sum', title: 'Two sum', trap: 'Why check before storing?',
    code: `def two_sum(nums, target):
    seen = {}
    for i, n in enumerate(nums):
        need = target - n
        if need in seen:
            return [seen[need], i]
        seen[n] = i

print(two_sum([4, 11, 7, 2], 9))
`,
  },
  {
    slug: 'shared-list', title: 'The list that changed itself', trap: 'Two names, one list',
    code: `marks = [71, 64, 88]
backup = marks
marks.append(95)
marks[0] = 0

copy = marks[:]
copy.append(100)

print(backup)
print(copy)
`,
  },
  {
    slug: 'default-argument', title: 'The default that remembers', trap: 'When is [] created?',
    code: `def add_student(name, group=[]):
    group.append(name)
    return group

first = add_student("Asha")
second = add_student("Ravi")
third = add_student("Meera", [])

print(first)
print(second)
print(third)
`,
  },
  {
    slug: 'binary-search', title: 'Binary search', trap: 'Where do low and high go?',
    code: `def binary_search(nums, target):
    low = 0
    high = len(nums) - 1
    while low <= high:
        mid = (low + high) // 2
        if nums[mid] == target:
            return mid
        if nums[mid] < target:
            low = mid + 1
        else:
            high = mid - 1
    return -1

print(binary_search([3, 8, 12, 17, 25, 31, 40], 31))
`,
  },
  {
    slug: 'fibonacci', title: 'Fibonacci, recursively', trap: 'How many calls does it make?',
    code: `def fib(n):
    if n < 2:
        return n
    a = fib(n - 1)
    b = fib(n - 2)
    return a + b

print(fib(5))
`,
  },
  {
    slug: 'bubble-sort', title: 'Bubble sort', trap: 'What does each pass finish?',
    code: `def bubble_sort(nums):
    n = len(nums)
    for i in range(n - 1):
        swapped = False
        for j in range(n - 1 - i):
            k = j + 1
            if nums[j] > nums[k]:
                nums[j], nums[k] = nums[k], nums[j]
                swapped = True
        if not swapped:
            break
    return nums

print(bubble_sort([5, 1, 4, 2, 3]))
`,
  },
  {
    slug: 'brackets', title: 'Balanced brackets', trap: 'What is left on the stack?',
    code: `def balanced(text):
    pairs = {")": "(", "]": "[", "}": "{"}
    stack = []
    for ch in text:
        if ch in "([{":
            stack.append(ch)
        elif ch in pairs:
            if not stack or stack.pop() != pairs[ch]:
                return False
    return not stack

print(balanced("{[()]}"))
print(balanced("([)]"))
`,
  },
  {
    slug: 'linked-list', title: 'Reverse a linked list', trap: 'Why save the next node first?',
    code: `class Node:
    def __init__(self, value, next=None):
        self.value = value
        self.next = next

def reverse(head):
    previous = None
    while head:
        following = head.next
        head.next = previous
        previous = head
        head = following
    return previous

items = Node(1, Node(2, Node(3)))
items = reverse(items)
print(items.value)
`,
  },
  {
    slug: 'hanoi', title: 'Tower of Hanoi', trap: 'Who moves the biggest disk?',
    code: `def move(n, start, end, spare):
    if n == 0:
        return
    move(n - 1, start, spare, end)
    end.append(start.pop())
    move(n - 1, spare, end, start)

left = [3, 2, 1]
middle = []
right = []
move(3, left, right, middle)
print(right)
`,
  },
  {
    slug: 'average-bug', title: 'Find the bug', trap: 'It works, until it doesn’t',
    code: `def average(marks):
    total = 0
    for m in marks:
        total += m
    return total / len(marks)

classes = {"A": [70, 90], "B": [55, 65, 60], "C": []}
for name, marks in classes.items():
    result = average(marks)
    print(name, result)
`,
  },
];
