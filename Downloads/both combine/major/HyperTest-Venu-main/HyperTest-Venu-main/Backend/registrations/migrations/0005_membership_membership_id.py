
from django.db import migrations, models


def assign_existing_membership_ids(apps, schema_editor):
    Membership = apps.get_model("registrations", "Membership")

    for membership in Membership.objects.order_by("id").iterator():
        membership.membership_id = f"ZP-MEM-{membership.id:06d}"
        membership.save(update_fields=["membership_id"])


def reverse_membership_ids(apps, schema_editor):
    Membership = apps.get_model("registrations", "Membership")
    Membership.objects.update(membership_id=None)


class Migration(migrations.Migration):

    dependencies = [
        ("registrations", "0004_alter_affiliateearningswallet_available_balance_and_more"),
    ]

    operations = [
        migrations.AddField(
            model_name="membership",
            name="membership_id",
            field=models.CharField(
                blank=True,
                editable=False,
                max_length=30,
                null=True,
                unique=True,
            ),
        ),
        migrations.RunPython(
            assign_existing_membership_ids,
            reverse_membership_ids,
        ),
    ]
