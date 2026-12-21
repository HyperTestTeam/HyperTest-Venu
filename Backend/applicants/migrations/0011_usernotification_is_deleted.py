from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('applicants', '0010_notificationbroadcast_target_emails'),
    ]

    operations = [
        migrations.AddField(
            model_name='usernotification',
            name='is_deleted',
            field=models.BooleanField(db_index=True, default=False),
        ),
    ]
