"""POST /items and GET /items against a real database (AC-1.x, AC-2.x)."""

import pytest
from django.test import Client

from stock.models import Item

pytestmark = [pytest.mark.integration, pytest.mark.django_db]


def post(payload: object):
    return Client().post("/items", data=payload, content_type="application/json")


def test_create_returns_201_with_the_stored_item():  # AC-1.1
    response = post({"name": "Bolt", "sku": "A-1", "quantity": 10})
    assert response.status_code == 201
    assert response.json() == {
        "id": Item.objects.get().id,
        "name": "Bolt",
        "sku": "A-1",
        "quantity": 10,
    }


def test_duplicate_sku_is_a_409_and_stores_no_second_item():  # AC-1.2
    post({"name": "Bolt", "sku": "A-1", "quantity": 10})
    response = post({"name": "Other", "sku": "A-1", "quantity": 3})
    assert response.status_code == 409
    body = response.json()
    assert body["error"] == "conflict"
    assert "A-1" in body["message"]
    assert Item.objects.count() == 1


def test_negative_quantity_is_a_400_and_stores_nothing():  # AC-1.3
    response = post({"name": "Bolt", "sku": "A-1", "quantity": -1})
    assert response.status_code == 400
    assert response.json()["error"] == "validation_failed"
    assert Item.objects.count() == 0


def test_zero_quantity_is_valid():  # AC-1.4
    assert post({"name": "Bolt", "sku": "A-1", "quantity": 0}).status_code == 201


@pytest.mark.parametrize(
    "payload",
    [
        {"sku": "A-1", "quantity": 1},
        {"name": "Bolt", "quantity": 1},
        {"name": "Bolt", "sku": "A-1"},
        {"name": "", "sku": "A-1", "quantity": 1},
        {"name": "Bolt", "sku": "", "quantity": 1},
        {"name": "Bolt", "sku": "A-1", "quantity": "abc"},
        {"name": "Bolt", "sku": "A-1", "quantity": 1.5},
    ],
)
def test_an_invalid_body_is_a_400(payload):  # AC-1.5
    response = post(payload)
    assert response.status_code == 400
    assert response.json()["error"] == "validation_failed"
    assert Item.objects.count() == 0


def test_sku_uniqueness_is_case_sensitive():  # AC-1.6
    post({"name": "Bolt", "sku": "A-1", "quantity": 1})
    assert post({"name": "Bolt", "sku": "a-1", "quantity": 1}).status_code == 201


def test_list_is_empty_without_items():  # AC-2.1
    response = Client().get("/items")
    assert response.status_code == 200
    assert response.json() == []


def test_list_returns_every_item_ordered_by_id():  # AC-2.2
    second = Item.objects.create(name="B", sku="B", quantity=1)
    third = Item.objects.create(name="C", sku="C", quantity=2)
    response = Client().get("/items")
    assert response.status_code == 200
    assert response.json() == [
        {"id": second.id, "name": "B", "sku": "B", "quantity": 1},
        {"id": third.id, "name": "C", "sku": "C", "quantity": 2},
    ]
