from flask import Flask, render_template, request, jsonify
from openai import OpenAI
import sqlite3
import os
from flask import session, redirect
from werkzeug.utils import secure_filename


app = Flask(__name__)

app.secret_key = "elitefitness123"

# YAHAN APNI OPENROUTER API KEY DAL
client = OpenAI(
    base_url="https://openrouter.ai/api/v1",
    api_key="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"
)

@app.route("/")
def home():
    return render_template("index.html")

@app.route("/ai-coach")
def ai_coach():

    if "user" not in session:
        return """
        <script>
        alert('⚠ Please Register or Login First');
        window.location='/register';
        </script>
        """

    return render_template("ai-coach.html")


@app.route("/membership")
def membership():
    return render_template("membership.html")



import sqlite3
from datetime import datetime, timedelta

@app.route("/buy-plan/<plan>")
def buy_plan(plan):

    if "user" not in session:
        return redirect("/login")

    if plan == "Basic":
        days = 30

    elif plan == "Premium":
        days = 90

    elif plan == "Elite":
        days = 365

    expiry = (
        datetime.now() +
        timedelta(days=days)
    ).strftime("%d-%m-%Y")

    conn = sqlite3.connect("gym.db")
    cursor = conn.cursor()

    cursor.execute(
        """
        UPDATE users
        SET plan=?, expiry_date=?
        WHERE name=?
        """,
        (
            plan,
            expiry,
            session["user"]
        )
    )

    conn.commit()
    conn.close()

    return redirect("/dashboard")



@app.route("/dashboard")
def dashboard():

    if "user" not in session:
        return redirect("/login")

    conn = sqlite3.connect("gym.db")
    cursor = conn.cursor()

    cursor.execute(
        """
        SELECT plan, expiry_date
        FROM users
        WHERE name=?
        """,
        (session["user"],)
    )

    data = cursor.fetchone()

    plan = None
    expiry = None

    if data:
        plan = data[0]
        expiry = data[1]

    conn.close()

    return render_template(
        "dashboard.html",
        name=session["user"],
        plan=plan,
        expiry=expiry
    )



@app.route("/register")
def register():
    return render_template("register.html")


@app.route("/register-user", methods=["POST"])
def register_user():

    name = request.form["name"]
    email = request.form["number"]
    password = request.form["password"]
    age = request.form["age"]
    weight = request.form["weight"]
    height = request.form["height"]
    goal = request.form["goal"]
    job = request.form["job"]

    conn = sqlite3.connect("gym.db", timeout=20)
    cursor = conn.cursor()

    try:

        # users table
        cursor.execute("""
        INSERT INTO users
        (name,email,password,plan,expiry_date)
        VALUES (?,?,?,?,?)
        """,
        (
            name,
            email,
            password,
            None,
            None
        ))

        # AI profile table
        cursor.execute("""
INSERT INTO user_profile
(
    username,
    weight,
    height,
    goal,
    age,
    job,
    experience
)
VALUES (?,?,?,?,?,?,?)
""",
(
    name,
    weight,
    height,
    goal,
    age,
    job,
    "Beginner"
))
        
        conn.commit()

    except Exception as e:

        conn.rollback()
        return f"Error: {e}"

    finally:

        conn.close()

    return redirect("/login")

@app.route("/login")
def login():
    return render_template("login.html")


@app.route("/login-user", methods=["POST"])
def login_user():

    email = request.form["number"]
    password = request.form["password"]

    conn = sqlite3.connect("gym.db")
    cursor = conn.cursor()

    cursor.execute(
        "SELECT * FROM users WHERE email=? AND password=?",
        (email,password)
    )

    user = cursor.fetchone()

    conn.close()

    if user:
        session["user"] = user[1]
        next_page = session.pop("next", "/dashboard")
        return redirect(next_page)

    return render_template("login-failed.html")




@app.route("/logout")
def logout():

    session.clear()

    return redirect("/")


@app.route("/save-profile", methods=["POST"])
def save_profile():

    weight = request.form["weight"]
    height = request.form["height"]
    goal = request.form["goal"]

    conn = sqlite3.connect("gym.db")
    cursor = conn.cursor()

    cursor.execute("""
    INSERT INTO user_profile
    (username,weight,height,goal)
    VALUES (?,?,?,?)
    """,
    (
        session["user"],
        weight,
        height,
        goal
    ))

    conn.commit()
    conn.close()

    return redirect("/dashboard")






from datetime import datetime

@app.route("/mark-attendance")
def mark_attendance():

    if "user" not in session:
        return redirect("/login")

    today = datetime.now().strftime("%d-%m-%Y")

    conn = sqlite3.connect("gym.db")
    cursor = conn.cursor()

    cursor.execute(
        "INSERT INTO attendance(username,date) VALUES(?,?)",
        (session["user"], today)
    )

    conn.commit()
    conn.close()

    return redirect("/dashboard")







@app.route("/admin")
def admin():

    if not session.get("admin"):
        return redirect("/admin-login")

    conn = sqlite3.connect("gym.db")
    cursor = conn.cursor()

    cursor.execute("SELECT COUNT(*) FROM users")
    total_users = cursor.fetchone()[0]
    
    cursor.execute("SELECT COUNT(*) FROM users WHERE plan='Basic'")
    basic_users = cursor.fetchone()[0]

    cursor.execute("SELECT COUNT(*) FROM users WHERE plan='Elite'")
    elite_users = cursor.fetchone()[0]



    cursor.execute("SELECT COUNT(*) FROM attendance")
    total_attendance = cursor.fetchone()[0]

    cursor.execute("SELECT COUNT(*) FROM users WHERE plan='Premium'")
    premium_users = cursor.fetchone()[0]
    
    
    cursor.execute("""
SELECT id,username,plan,screenshot,status
FROM payments
WHERE status='Pending'
""")

    payments = cursor.fetchall()
    
    
    

    cursor.execute("""
    SELECT name,email,plan,expiry_date
    FROM users
    """)

    members = cursor.fetchall()

    from datetime import datetime

    updated_members = []

    for member in members:

        expiry = member[3]

        try:

            expiry_date = datetime.strptime(
                expiry,
                "%d-%m-%Y"
            )

            if expiry_date < datetime.now():

                member = (
                    member[0],
                    member[1],
                    member[2],
                    "Expired"
                )

        except:
            pass

        updated_members.append(member)

    members = updated_members

    conn.close()

    return render_template(
    "admin.html",
    total_users=total_users,
    total_attendance=total_attendance,
    premium_users=premium_users,
    basic_users=basic_users,
    elite_users=elite_users,
    members=members,
    payments=payments
)


@app.route("/admin-login")
def admin_login():
    return render_template("admin-login.html")


@app.route("/admin-auth", methods=["POST"])
def admin_auth():

    username = request.form["username"]
    password = request.form["password"]

    if username == "admin" and password == "Aadil@2004":

        session["admin"] = True

        return redirect("/admin")

    return "Invalid Admin Login"


@app.route("/admin-logout")
def admin_logout():

    session.pop("admin", None)

    return redirect("/admin-login")



#admin delete user

@app.route("/delete-user/<phone>")
def delete_user(phone):

    conn = sqlite3.connect("gym.db")
    cursor = conn.cursor()

    cursor.execute(
        "SELECT name FROM users WHERE email=?",
        (phone,)
    )
    result = cursor.fetchone()
    username = result[0] if result else None

    cursor.execute(
        "DELETE FROM users WHERE email=?",
        (phone,)
    )

    if username:
        cursor.execute(
            "DELETE FROM user_profile WHERE username=?",
            (username,)
        )

    conn.commit()
    conn.close()

    return redirect("/admin")




from datetime import datetime, timedelta




@app.route("/payment/<plan>")
def payment(plan):

    if "user" not in session:
        return redirect("/login")

    return render_template(
        "payment.html",
        plan=plan
    )


@app.route("/payment-done/<plan>", methods=["POST"])
def payment_done(plan):

    screenshot = request.files["screenshot"]

    filename = screenshot.filename

    screenshot.save(
        "static/uploads/" + filename
    )

    conn = sqlite3.connect("gym.db")
    cursor = conn.cursor()

    cursor.execute(
        """
        INSERT INTO payments
        (username,plan,screenshot)
        VALUES(?,?,?)
        """,
        (
            session["user"],
            plan,
            filename
        )
    )

    conn.commit()
    conn.close()

    return render_template(
        "payment-done.html"
    )



@app.route("/submit-payment", methods=["POST"])
def submit_payment():

    if "user" not in session:
        return redirect("/login")

    plan = request.form["plan"]

    screenshot = request.files["screenshot"]

    filename = screenshot.filename

    screenshot.save(
        "static/payments/" + filename
    )

    conn = sqlite3.connect("gym.db")
    cursor = conn.cursor()

    cursor.execute(
        """
        INSERT INTO payments
        (username,plan,screenshot)
        VALUES(?,?,?)
        """,
        (
            session["user"],
            plan,
            filename
        )
    )

    conn.commit()
    conn.close()

    return "Payment Submitted ✅ Waiting For Admin Approval"



@app.route("/approve-payment/<int:id>")
def approve_payment(id):

    if not session.get("admin"):
        return redirect("/admin-login")

    conn = sqlite3.connect("gym.db")
    cursor = conn.cursor()

    cursor.execute("""
    SELECT username,plan
    FROM payments
    WHERE id=?
    """, (id,))

    data = cursor.fetchone()

    username = data[0]
    plan = data[1]

    from datetime import datetime, timedelta

    if plan == "Basic":
        days = 30
    elif plan == "Premium":
        days = 90
    else:
        days = 365

    expiry = (
        datetime.now() +
        timedelta(days=days)
    ).strftime("%d-%m-%Y")

    cursor.execute("""
    UPDATE users
    SET plan=?, expiry_date=?
    WHERE name=?
    """, (plan, expiry, username))

    cursor.execute("""
    UPDATE payments
    SET status='Approved'
    WHERE id=?
    """, (id,))

    conn.commit()
    conn.close()

    return redirect("/admin")




@app.route("/all-profiles")
def all_profiles():

    conn = sqlite3.connect("gym.db")
    cursor = conn.cursor()

    cursor.execute("SELECT * FROM user_profile")

    data = cursor.fetchall()

    conn.close()

    return str(data)



@app.route("/contact")
def contact():
    return render_template("contact.html")














@app.route("/fitness-chat", methods=["POST"])
def fitness_chat():
    

   
    

    try:
        data = request.get_json()
        user_message = data["message"]
        
        
        import re

        msg = user_message.lower()

        conn = sqlite3.connect("gym.db")
        cursor = conn.cursor()

        # Weight
        weight_match = re.search(r"my weight is (\d+)", msg)
        if weight_match:

            weight = weight_match.group(1)

            cursor.execute("""
            UPDATE user_profile
            SET weight=?
            WHERE username=?
            """, (weight, session["user"]))

            conn.commit()

            return jsonify({
                "reply": f"✅ Weight saved: {weight} kg"
            })

        # Height
        height_match = re.search(r"my height is (\d+)", msg)
        if height_match:

            height = height_match.group(1)

            cursor.execute("""
            UPDATE user_profile
            SET height=?
            WHERE username=?
            """, (height, session["user"]))

            conn.commit()

            return jsonify({
                "reply": f"✅ Height saved: {height} cm"
            })
            
            
        # Goal
        goal_match = re.search(r"my goal is (.+)", msg)
        if goal_match:

            goal = goal_match.group(1)

            cursor.execute("""
            UPDATE user_profile
            SET goal=?
            WHERE username=?
            """, (goal, session["user"]))

            conn.commit()

            return jsonify({
                "reply": f"✅ Goal saved: {goal}"
            })
            
            
            
            
            
            
            
            
            

        # Age
        age_match = re.search(r"i am (\d+) years old", msg)
        if age_match:

            age = age_match.group(1)

            cursor.execute("""
            UPDATE user_profile
            SET age=?
            WHERE username=?
            """, (age, session["user"]))

            conn.commit()

            return jsonify({
                "reply": f"✅ Age saved: {age}"
            })

        conn.close()
        
        
        
        
        
        
        
        
        conn = sqlite3.connect("gym.db")
        cursor = conn.cursor()

        cursor.execute("""
        SELECT plan, expiry_date
        FROM users
        WHERE name=?
        """, (session["user"],))

        user_data = cursor.fetchone()

        plan = user_data[0] if user_data else "No Plan"
        expiry = user_data[1] if user_data else "N/A"

        cursor.execute("""
        SELECT weight,height,goal,age
        FROM user_profile
        WHERE username=?
        """, (session["user"],))

        profile = cursor.fetchone()
        
        print("SESSION USER =", session.get("user"))
        print("MESSAGE =", user_message)
        print("PROFILE =", profile)

        if profile:
            weight = profile[0]
            height = profile[1]
            goal = profile[2]
            age = profile[3]
        else:
            weight = "Unknown"
            height = "Unknown"
            goal = "Not Set"
            age = "Unknown"

        conn.close()

        response = client.chat.completions.create(
            model="openai/gpt-4o-mini",
            messages=[
                {
                    "role": "system",
                    "content": f"""
You are  titan fitness AI Coach.

You were created by Pathan Adil Khan,
Founder of  titan fitness Gym.


If someone asks:
Who made you?
Who created you?

Reply:
I was developed by Pathan Adil Khan,
Founder of  titan fitness Gym. He is a developer and fitness enthusiast who wanted to create an AI coach to help gym members achieve their fitness goals.

Current User Details:

Name: {session["user"]}
Plan: {plan}
Expiry: {expiry}

Weight: {weight}
Height: {height}
Goal: {goal}
Age: {age}

Use this information while answering.

Always format answers properly.

Use:
- headings
- bullet points
- numbered lists

Leave blank lines between sections.



Help users with:
- Weight gain
- Fat loss
- Muscle building
- Workout plans
- Diet plans
- Gym tips
"""


                },
                {
                    "role": "user",
                    "content": user_message
                }
            ]
        )

        reply = response.choices[0].message.content

        return jsonify({
            "reply": reply
        })

    except Exception as e:
        print("ERROR:", e)

        return jsonify({
            "reply": str(e)
        })

if __name__ == "__main__":
    app.run(debug=True)