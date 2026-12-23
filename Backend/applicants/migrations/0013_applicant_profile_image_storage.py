from django.db import migrations, models

import applicants.profile_image


class Migration(migrations.Migration):

    dependencies = [
        ('applicants', '0012_merge_20261222_1851'),
    ]

    operations = [
        migrations.CreateModel(
            name='ApplicantProfileImage',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('name', models.CharField(max_length=120, unique=True)),
                ('content_type', models.CharField(default='image/jpeg', max_length=50)),
                ('size', models.PositiveIntegerField(default=0)),
                ('data', models.BinaryField()),
                ('created_at', models.DateTimeField(auto_now_add=True)),
            ],
            options={
                'ordering': ['-created_at'],
            },
        ),
        migrations.AlterField(
            model_name='applicant',
            name='profile_image',
            field=models.ImageField(
                blank=True,
                null=True,
                storage=applicants.profile_image.DatabaseProfileImageStorage(),
                upload_to='applicant_profiles/',
            ),
        ),
    ]
