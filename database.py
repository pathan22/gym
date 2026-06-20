import sqlite3

conn = sqlite3.connect("gym.db")
cursor = conn.cursor()

try:
   cursor.execute(
    "ALTER TABLE users ADD COLUMN plan TEXT"
)

   cursor.execute(
    "ALTER TABLE users ADD COLUMN expiry_date TEXT"
)
except sqlite3.OperationalError:
    pass

conn.commit()
conn.close()

print("Membership columns ready ✅")



import sqlite3

conn = sqlite3.connect("gym.db")
cursor = conn.cursor()

cursor.execute("""
CREATE TABLE IF NOT EXISTS attendance(
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT,
    date TEXT
)
""")

conn.commit()
conn.close()



import sqlite3

conn = sqlite3.connect("gym.db")
cursor = conn.cursor()

try:
    cursor.execute(
        "ALTER TABLE users ADD COLUMN role TEXT DEFAULT 'user'"
    )
except:
    pass

conn.commit()
conn.close()


conn = sqlite3.connect("gym.db")
cursor = conn.cursor()

cursor.execute(
    "UPDATE users SET role='admin' WHERE name='Pathan Adil'"
)

conn.commit()
conn.close()

import sqlite3

conn = sqlite3.connect("gym.db")
cursor = conn.cursor()

cursor.execute("""
UPDATE users
SET plan=NULL,
expiry_date=NULL
WHERE plan='Basic'
""")

conn.commit()
conn.close()

print("Done ✅")



import sqlite3

conn = sqlite3.connect("gym.db")
cursor = conn.cursor()

cursor.execute("""
CREATE TABLE IF NOT EXISTS user_profile(
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT,
    weight TEXT,
    height TEXT,
    goal TEXT
)
""")

conn.commit()
conn.close()

print("Profile table ready ✅")








import sqlite3

conn = sqlite3.connect("gym.db")
cursor = conn.cursor()

cursor.execute("""
CREATE TABLE IF NOT EXISTS payments(
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT,
    plan TEXT,
    screenshot TEXT,
    status TEXT DEFAULT 'Pending'
)
""")

conn.commit()
conn.close()

print("Payments table ready ✅")





import sqlite3

conn = sqlite3.connect("gym.db")
cursor = conn.cursor()

try:
    cursor.execute("ALTER TABLE user_profile ADD COLUMN age TEXT")
except:
    pass

try:
    cursor.execute("ALTER TABLE user_profile ADD COLUMN job TEXT")
except:
    pass

try:
    cursor.execute("ALTER TABLE user_profile ADD COLUMN experience TEXT")
except:
    pass

conn.commit()
conn.close()

print("AI Memory fields ready ✅")



import sqlite3

conn = sqlite3.connect("gym.db")
cursor = conn.cursor()

cursor.execute("SELECT sql FROM sqlite_master WHERE name='user_profile'")
print(cursor.fetchone())

conn.close()


import sqlite3

conn = sqlite3.connect("gym.db")
cursor = conn.cursor()

cursor.execute(
    "DELETE FROM user_profile WHERE username='faa'"
)

conn.commit()
conn.close()

print("Deleted")