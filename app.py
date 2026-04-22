from flask import Flask, render_template, request, session, redirect, url_for, jsonify
import pickle
import numpy as np
import os
import sqlite3
import json
from datetime import datetime
from werkzeug.security import generate_password_hash, check_password_hash

# Create Flask app
app = Flask(__name__)
app.secret_key = "healthbridge_super_secret_key_123"
app.config['TEMPLATES_AUTO_RELOAD'] = True

# Database setup
def init_db():
    conn = sqlite3.connect('users.db')
    c = conn.cursor()
    c.execute('''CREATE TABLE IF NOT EXISTS users
                 (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT UNIQUE, password TEXT)''')
    c.execute('''CREATE TABLE IF NOT EXISTS history
                 (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT, date TEXT, risk_percentage REAL, risk_level TEXT, summary TEXT, inputs_json TEXT, recommendations_json TEXT)''')
    # Add default admin if not exists
    c.execute("SELECT * FROM users WHERE username='admin'")
    if not c.fetchone():
        c.execute("INSERT INTO users (username, password) VALUES (?, ?)", 
                  ('admin', generate_password_hash('password')))
    conn.commit()
    conn.close()

init_db()

# Load trained model
model = pickle.load(open("model.pkl", "rb"))

# Home route
@app.route("/")
def home():
    if not session.get('logged_in'):
        return redirect(url_for('login'))
    return render_template("index.html")

# Login route
@app.route("/login", methods=["GET", "POST"])
def login():
    if request.method == "POST":
        username = request.form.get("username", "").strip()
        password = request.form.get("password", "").strip()
        
        conn = sqlite3.connect('users.db')
        c = conn.cursor()
        c.execute("SELECT password FROM users WHERE LOWER(username)=?", (username.lower(),))
        user = c.fetchone()
        conn.close()

        if user and check_password_hash(user[0], password):
            session['logged_in'] = True
            session['username'] = username
            return redirect(url_for('home'))
        else:
            return render_template("login.html", error="Invalid Credentials. Please try again.")
    return render_template("login.html")

# Signup route
@app.route("/signup", methods=["GET", "POST"])
def signup():
    if request.method == "POST":
        username = request.form.get("username", "").strip()
        password = request.form.get("password", "").strip()
        
        if not username or not password:
            return render_template("signup.html", error="Username and password are required.")
            
        conn = sqlite3.connect('users.db')
        c = conn.cursor()
        c.execute("SELECT * FROM users WHERE LOWER(username)=?", (username.lower(),))
        if c.fetchone():
            conn.close()
            return render_template("signup.html", error="Username already exists. Please choose another.")
            
        hashed_pw = generate_password_hash(password)
        c.execute("INSERT INTO users (username, password) VALUES (?, ?)", (username, hashed_pw))
        conn.commit()
        conn.close()
        
        return render_template("login.html", success="Account created successfully! You can now log in.")
        
    return render_template("signup.html")

# Logout route
@app.route("/logout")
def logout():
    session.pop('logged_in', None)
    return redirect(url_for('login'))

# Prediction route
@app.route("/predict", methods=["POST"])
def predict():
    if not session.get('logged_in'):
        return jsonify({'error': 'Unauthorized', 'redirect': url_for('login')}), 401
        
    try:
        # Get input values from form by specific names to avoid ordering issues
        # The model expects exactly 8 features: 
        # Pregnancies, Glucose, BloodPressure, SkinThickness, Insulin, BMI, DiabetesPedigreeFunction, Age
        pregnancies = 0.0 # Default value since we removed it from UI
        glucose = float(request.form.get("Glucose", 0))
        blood_pressure = float(request.form.get("BloodPressure", 0))
        skin_thickness = float(request.form.get("SkinThickness", 0))
        insulin = float(request.form.get("Insulin", 0))
        bmi = float(request.form.get("BMI", 0))
        dpf = float(request.form.get("DiabetesPedigreeFunction", 0))
        age = float(request.form.get("Age", 0))
        
        input_features = [pregnancies, glucose, blood_pressure, skin_thickness, insulin, bmi, dpf, age]
        
        # Convert to numpy array
        final_features = np.array([input_features])
        
        # Prediction
        prediction = model.predict(final_features)
        
        # We can also get probability if the model supports it
        proba = 0
        if hasattr(model, "predict_proba"):
            # get probability of positive class
            proba = model.predict_proba(final_features)[0][1] * 100
        else:
            # Fake probability if not available
            proba = 85.0 if prediction[0] == 1 else 15.0

        # Output result
        is_high_risk = bool(prediction[0] == 1)
        
        if is_high_risk:
            output = "High Risk of Diabetes"
        else:
            output = "Low Risk of Diabetes"

        # Generate personalized recommendations
        recommendations = []
        
        # BMI recommendations
        if bmi >= 30:
            recommendations.append({
                "title": "Weight Management",
                "text": "Your BMI indicates obesity. Focus on structured weight loss programs and regular cardiovascular exercise.",
                "category": "Lifestyle Improvements",
                "severity": "red",
                "icon": "weight"
            })
        elif bmi >= 25:
            recommendations.append({
                "title": "Exercise & Diet",
                "text": "Your BMI is in the overweight range. Consider incorporating more physical activity and a balanced diet.",
                "category": "Lifestyle Improvements",
                "severity": "yellow",
                "icon": "weight"
            })
            
        # Glucose recommendations
        if glucose >= 140:
            recommendations.append({
                "title": "Sugar Monitoring",
                "text": "High glucose levels detected. Immediate dietary changes and regular blood sugar monitoring are advised. Consult a doctor.",
                "category": "Medical Advice",
                "severity": "red",
                "icon": "blood"
            })
        elif glucose >= 100:
            recommendations.append({
                "title": "Dietary Adjustments",
                "text": "Your glucose levels are elevated. Reduce intake of refined carbohydrates and sugary foods.",
                "category": "Lifestyle Improvements",
                "severity": "yellow",
                "icon": "blood"
            })
            
        # Age recommendations
        if age >= 45:
            recommendations.append({
                "title": "Regular Checkups",
                "text": "Given your age group, annual comprehensive health screenings are highly recommended.",
                "category": "Preventive Measures",
                "severity": "yellow",
                "icon": "heart"
            })
            
        # Default if everything is mostly fine
        if len(recommendations) == 0:
            recommendations.append({
                "title": "Maintain Healthy Habits",
                "text": "Your metrics look good! Continue with a balanced diet, regular exercise, and adequate sleep.",
                "category": "Preventive Measures",
                "severity": "green",
                "icon": "check"
            })

        # Determine risk level based on thresholds
        if proba >= 75:
            risk_level = "High"
        elif proba >= 40:
            risk_level = "Medium"
        else:
            risk_level = "Low"

        # Save to database
        try:
            conn = sqlite3.connect('users.db')
            c = conn.cursor()
            inputs_dict = {
                "Glucose": glucose, "BloodPressure": blood_pressure,
                "SkinThickness": skin_thickness, "Insulin": insulin,
                "BMI": bmi, "DiabetesPedigreeFunction": dpf, "Age": age
            }
            c.execute("INSERT INTO history (username, date, risk_percentage, risk_level, summary, inputs_json, recommendations_json) VALUES (?, ?, ?, ?, ?, ?, ?)",
                      (session['username'], datetime.now().isoformat(), round(proba, 1), risk_level, output, json.dumps(inputs_dict), json.dumps(recommendations)))
            conn.commit()
            conn.close()
        except Exception as db_err:
            print("DB Error saving history:", db_err)

        # Check if it was an AJAX hit
        if request.headers.get("X-Requested-With") == "HTMLElement" or request.accept_mimetypes.accept_json or 'XMLHttpRequest' in request.headers.get('X-Requested-With', ''):
            return jsonify({
                "success": True,
                "prediction_text": output,
                "is_high_risk": is_high_risk,
                "probability": round(proba, 1),
                "recommendations": recommendations
            })

        return render_template("index.html", prediction_text=output, probability=round(proba, 1), is_high_risk=is_high_risk)

    except Exception as e:
        if request.accept_mimetypes.accept_json or request.headers.get("X-Requested-With") == "XMLHttpRequest":
            return jsonify({"success": False, "error": str(e)}), 400
        return render_template("index.html", prediction_text="Error: " + str(e))


# History routes
@app.route("/history", methods=["GET"])
def get_history():
    if not session.get('logged_in'):
        return jsonify({'error': 'Unauthorized'}), 401
    
    conn = sqlite3.connect('users.db')
    c = conn.cursor()
    c.execute("SELECT id, date, risk_percentage, risk_level, summary, inputs_json, recommendations_json FROM history WHERE username=? ORDER BY date DESC", (session['username'],))
    records = c.fetchall()
    conn.close()
    
    history_list = []
    for r in records:
        history_list.append({
            "id": r[0],
            "date": r[1],
            "risk_percentage": r[2],
            "risk_level": r[3],
            "summary": r[4],
            "inputs": json.loads(r[5]) if r[5] else {},
            "recommendations": json.loads(r[6]) if r[6] else []
        })
    return jsonify({"success": True, "history": history_list})

@app.route("/history/<int:item_id>", methods=["DELETE"])
def delete_history_item(item_id):
    if not session.get('logged_in'):
        return jsonify({'error': 'Unauthorized'}), 401
        
    conn = sqlite3.connect('users.db')
    c = conn.cursor()
    c.execute("DELETE FROM history WHERE id=? AND username=?", (item_id, session['username']))
    conn.commit()
    conn.close()
    return jsonify({"success": True})

@app.route("/history/clear", methods=["DELETE"])
def clear_history():
    if not session.get('logged_in'):
        return jsonify({'error': 'Unauthorized'}), 401
        
    conn = sqlite3.connect('users.db')
    c = conn.cursor()
    c.execute("DELETE FROM history WHERE username=?", (session['username'],))
    conn.commit()
    conn.close()
    return jsonify({"success": True})

# Run app (IMPORTANT for Render)
if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))  # dynamic port for deployment
    app.run(host="0.0.0.0", port=port)
