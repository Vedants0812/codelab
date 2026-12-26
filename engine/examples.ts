export interface Example {
  slug: string;
  title: string;
  trap: string;
  code: string;
  /** Another version to try in Compare. */
  against?: { about: string; code: string };
}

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
    against: {
      about: 'This version has one character changed on the while line',
      code: `def binary_search(nums, target):
    low = 0
    high = len(nums) - 1
    while low < high:
        mid = (low + high) // 2
        if nums[mid] == target:
            return mid
        if nums[mid] < target:
            low = mid + 1
        else:
            high = mid - 1
    return -1
`,
    },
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
    against: {
      about: 'This version uses a loop instead of calling itself',
      code: `def fib(n):
    a, b = 0, 1
    for _ in range(n):
        a, b = b, a + b
    return a
`,
    },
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
    against: {
      about: 'This version is a merge sort, which splits the list in half',
      code: `def merge_sort(nums):
    if len(nums) < 2:
        return nums
    mid = len(nums) // 2
    left = merge_sort(nums[:mid])
    right = merge_sort(nums[mid:])
    out = []
    i = j = 0
    while i < len(left) and j < len(right):
        if left[i] <= right[j]:
            out.append(left[i])
            i += 1
        else:
            out.append(right[j])
            j += 1
    return out + left[i:] + right[j:]
`,
    },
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
    against: {
      about: 'This version only counts the brackets',
      code: `def balanced(text):
    for left, right in ["()", "[]", "{}"]:
        if text.count(left) != text.count(right):
            return False
    return True
`,
    },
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
    against: {
      about: 'This version checks for an empty class first',
      code: `def average(marks):
    if not marks:
        return 0
    return sum(marks) / len(marks)
`,
    },
  },
  {
    slug: 'array-slice', title: 'The slice that isn’t a copy', trap: 'numpy shares, lists don’t',
    code: `import numpy as np

marks = np.array([71, 64, 88, 95])
top = marks[:2]
top[0] = 0

safe = marks[:2].copy()
safe[1] = 100

print(marks)
print(safe)
`,
  },
  {
    slug: 'pass-list', title: 'Who passed?', trap: 'Which rows does pandas keep?',
    code: `import pandas as pd

def passed(table, cutoff):
    good = table[table["marks"] >= cutoff]
    found = []
    for name in good["name"]:
        found.append(name)
    return found

names = ["Asha", "Ravi", "Meera", "Kabir"]
marks = [91, 38, 74, 55]
df = pd.DataFrame({"name": names, "marks": marks})

print(passed(df, 60))
print(passed(df, 40))
`,
  },
];
