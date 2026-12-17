def test_change_revokes_all_sessions(browser):
    first, second = browser(), browser()
    login = {"email": "profile@example.org", "password": "first-test-password"}
    assert first.post("/api/register", json={**login, "name": "Пётр"}).status_code == 201
    for client in (first, second):
        response = client.post("/api/login", json=login)
        client.headers["x-csrf-token"] = response.json()["csrf"]
    new = "another-test-password"
    update = {"current": "wrong", "password": new}
    assert first.post("/api/password", json=update).status_code == 400
    assert second.get("/api/me").status_code == 200
    update["current"] = login["password"]
    assert first.post("/api/password", json=update).status_code == 200
    for client in (first, second):
        assert client.get("/api/me").status_code == 401
    assert first.post("/api/login", json=login).status_code == 401
    assert first.post("/api/login", json={**login, "password": new}).status_code == 200
