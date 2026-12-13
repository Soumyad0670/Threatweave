def test_registration_and_login(client):
    user = {
        "username": "analyst",
        "email": "analyst@example.com",
        "password": "secure-password",
        "full_name": "Security Analyst",
    }

    response = client.post("/api/v1/auth/register", json=user)
    assert response.status_code == 200
    assert response.json()["username"] == user["username"]

    duplicate_email = {**user, "username": "another"}
    response = client.post("/api/v1/auth/register", json=duplicate_email)
    assert response.status_code == 400
    assert response.json()["detail"] == "Email already registered"

    response = client.post("/api/v1/auth/login", json={
        "username": user["username"],
        "password": user["password"],
    })
    assert response.status_code == 200
    token = response.json()["access_token"]
    profile = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert profile.status_code == 200
    assert profile.json()["email"] == user["email"]


def test_registration_rejects_duplicate_username(client):
    user = {
        "username": "analyst",
        "email": "analyst@example.com",
        "password": "secure-password",
        "full_name": "Security Analyst",
    }
    assert client.post("/api/v1/auth/register", json=user).status_code == 200

    response = client.post("/api/v1/auth/register", json={
        **user,
        "email": "another@example.com",
    })
    assert response.status_code == 400
    assert response.json()["detail"] == "Username already registered"
