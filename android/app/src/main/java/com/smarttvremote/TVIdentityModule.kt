package com.smarttvremote

import android.util.Base64
import android.content.Context
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.Arguments
import org.bouncycastle.asn1.x500.X500Name
import org.bouncycastle.cert.jcajce.JcaX509CertificateConverter
import org.bouncycastle.cert.jcajce.JcaX509v3CertificateBuilder
import org.bouncycastle.cert.jcajce.JcaX509ExtensionUtils
import org.bouncycastle.operator.jcajce.JcaContentSignerBuilder
import java.io.File
import java.math.BigInteger
import java.security.KeyPairGenerator
import java.security.MessageDigest
import java.security.KeyFactory
import java.security.SecureRandom
import java.security.spec.PKCS8EncodedKeySpec
import java.security.interfaces.RSAPublicKey
import java.security.interfaces.RSAPrivateKey
import java.security.cert.CertificateFactory
import java.security.cert.X509Certificate
import java.util.Date
import org.bouncycastle.asn1.x509.BasicConstraints
import org.bouncycastle.asn1.x509.KeyUsage
import org.bouncycastle.asn1.x509.ExtendedKeyUsage
import org.bouncycastle.asn1.x509.KeyPurposeId
import org.bouncycastle.asn1.x509.GeneralName
import org.bouncycastle.asn1.x509.GeneralNames
import org.bouncycastle.asn1.pkcs.PrivateKeyInfo

class TVIdentityModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  companion object {
    private const val CERT_FILE = "smarttvremote-client.crt"
    private const val KEY_FILE = "smarttvremote-client.key"
    private const val VERSION_FILE = "smarttvremote-client.identity-version"
    private const val REQUIRED_IDENTITY_VERSION = "5"
  }

  override fun getName(): String = "TVIdentity"

  private fun pem(type: String, bytes: ByteArray): String {
    val encoded = Base64.encodeToString(bytes, Base64.NO_WRAP)
    val lines = encoded.chunked(64).joinToString("\n")
    return "-----BEGIN $type-----\n$lines\n-----END $type-----\n"
  }

  private fun parseStoredPrivateKey(pem: String): java.security.PrivateKey {
    if (pem.contains("BEGIN RSA PRIVATE KEY")) {
      val der = Base64.decode(
        pem
          .replace("-----BEGIN RSA PRIVATE KEY-----", "")
          .replace("-----END RSA PRIVATE KEY-----", "")
          .replace(Regex("\\s"), ""),
        Base64.DEFAULT
      )
      val rsa = org.bouncycastle.asn1.pkcs.RSAPrivateKey.getInstance(
        org.bouncycastle.asn1.ASN1Primitive.fromByteArray(der)
      )
      return KeyFactory.getInstance("RSA").generatePrivate(
        java.security.spec.RSAPrivateKeySpec(
          rsa.modulus,
          rsa.privateExponent
        )
      )
    }

    val begin = "-----BEGIN PRIVATE KEY-----"
    val end = "-----END PRIVATE KEY-----"
    val encoded = pem
      .replace(begin, "")
      .replace(end, "")
      .replace(Regex("\\s"), "")
    val der = Base64.decode(encoded, Base64.DEFAULT)
    return KeyFactory.getInstance("RSA")
      .generatePrivate(PKCS8EncodedKeySpec(der))
  }

  private fun generateIdentity(): Map<String, String> {
    val certFile = File(reactContext.filesDir, CERT_FILE)
    val keyFile = File(reactContext.filesDir, KEY_FILE)
    val versionFile = File(reactContext.filesDir, VERSION_FILE)

    val existingIdentityValid = if (
      certFile.exists() &&
      keyFile.exists() &&
      versionFile.exists() &&
      versionFile.readText() == REQUIRED_IDENTITY_VERSION
    ) {
      try {
        val existingCertificate =
          CertificateFactory.getInstance("X.509").generateCertificate(
            java.io.ByteArrayInputStream(
              certFile.readText().toByteArray(Charsets.US_ASCII)
            )
          ) as X509Certificate
        val existingPrivateKey = parseStoredPrivateKey(keyFile.readText())
        if (existingPrivateKey !is RSAPrivateKey) {
          throw IllegalArgumentException("Stored private key is not RSA")
        }
        val now = System.currentTimeMillis()
        val oneYearAgo = now - 365L * 24 * 60 * 60 * 1000
        val needsOldCertReplacement =
          existingCertificate.notBefore.time > oneYearAgo ||
          existingCertificate.notAfter.time < now + 9L * 365L * 24 * 60 * 60 * 1000 ||
          existingCertificate.publicKey !is RSAPublicKey ||
          (existingCertificate.publicKey as RSAPublicKey).modulus.bitLength() != 2048 ||
          (existingCertificate.publicKey as RSAPublicKey).modulus !=
            existingPrivateKey.modulus ||
          existingCertificate.subjectX500Principal.name != "CN=SmartTVRemote" ||
          existingCertificate.issuerX500Principal.name != "CN=SmartTVRemote"
        !needsOldCertReplacement
      } catch (_: Exception) {
        false
      }
    } else {
      false
    }

    val keyPair =
      if (existingIdentityValid) {
        null
      } else {
        val generator = KeyPairGenerator.getInstance("RSA")
        generator.initialize(2048)
        generator.generateKeyPair()
      }

    val certificatePem: String
    val privateKeyPem: String
    val publicKey: RSAPublicKey

    if (keyPair == null) {
      certificatePem = certFile.readText()
      privateKeyPem = keyFile.readText()
      val certificate = CertificateFactory.getInstance("X.509")
        .generateCertificate(java.io.ByteArrayInputStream(
          certificatePem.toByteArray(Charsets.US_ASCII)
        )) as X509Certificate
      publicKey = certificate.publicKey as RSAPublicKey
    } else {
      val now = System.currentTimeMillis()
      val notBefore = Date(now - 365L * 24 * 60 * 60 * 1000)
      val notAfter = Date(now + 10L * 365L * 24 * 60 * 60 * 1000)
      val serial = BigInteger.valueOf(1000)
      val name = X500Name("CN=SmartTVRemote")
      val certificateBuilder = JcaX509v3CertificateBuilder(
        name,
        serial,
        notBefore,
        notAfter,
        name,
        keyPair.public
      )
      val extensionUtils = JcaX509ExtensionUtils()
      certificateBuilder.addExtension(
        org.bouncycastle.asn1.x509.Extension.subjectKeyIdentifier,
        false,
        extensionUtils.createSubjectKeyIdentifier(keyPair.public)
      )
      certificateBuilder.addExtension(
        org.bouncycastle.asn1.x509.Extension.basicConstraints,
        true,
        BasicConstraints(true)
      )
      certificateBuilder.addExtension(
        org.bouncycastle.asn1.x509.Extension.subjectAlternativeName,
        false,
        GeneralNames(
          arrayOf(GeneralName(GeneralName.dNSName, "SmartTVRemote"))
        )
      )
      val signer = JcaContentSignerBuilder("SHA256withRSA")
        .build(keyPair.private)
      val certificate = JcaX509CertificateConverter()
        .getCertificate(certificateBuilder.build(signer))

      certificatePem = pem("CERTIFICATE", certificate.encoded)
      val pkcs1Bytes = PrivateKeyInfo
        .getInstance(keyPair.private.encoded)
        .parsePrivateKey()
        .toASN1Primitive()
        .encoded
      privateKeyPem = pem("RSA PRIVATE KEY", pkcs1Bytes)
      certFile.writeText(certificatePem)
      keyFile.writeText(privateKeyPem)
      versionFile.writeText(REQUIRED_IDENTITY_VERSION)
      publicKey = keyPair.public as RSAPublicKey
    }

    return mapOf(
      "certificate" to certificatePem,
      "privateKey" to privateKeyPem,
      "modulus" to publicKey.modulus.toString(16).uppercase(),
      "exponent" to publicKey.publicExponent.toString(16).uppercase()
    )
  }

  private fun parseHexInteger(value: String): ByteArray {
    val clean = value.removePrefix("0x").removePrefix("0X").trim()
    var result = clean
    if (result.length % 2 != 0) {
      result = "0$result"
    }
    return result.chunked(2).map { it.toInt(16).toByte() }.toByteArray()
  }

  @ReactMethod
  fun getIdentity(promise: Promise) {
    try {
      val identity = generateIdentity()
      val map = Arguments.createMap()
      map.putString("certificate", identity["certificate"])
      map.putString("privateKey", identity["privateKey"])
      map.putString("modulus", identity["modulus"])
      map.putString("exponent", identity["exponent"])
      promise.resolve(map)
    } catch (error: Exception) {
      promise.reject("TV_IDENTITY_ERROR", error.message, error)
    }
  }

  @ReactMethod
  fun storePinnedServerCertificate(
    host: String,
    fingerprint: String,
    pem: String,
    promise: Promise
  ) {
    try {
      val preferences = reactContext.getSharedPreferences(
        "smarttvremote_tv_certs",
        Context.MODE_PRIVATE
      )
      preferences.edit()
        .putString("$host.fingerprint", fingerprint)
        .putString("$host.certificate", pem)
        .apply()
      promise.resolve(true)
    } catch (error: Exception) {
      promise.reject("STORE_TV_CERT_ERROR", error.message, error)
    }
  }

  @ReactMethod
  fun getPinnedServerCertificate(host: String, promise: Promise) {
    try {
      val preferences = reactContext.getSharedPreferences(
        "smarttvremote_tv_certs",
        Context.MODE_PRIVATE
      )
      val map = Arguments.createMap()
      map.putString("fingerprint", preferences.getString("$host.fingerprint", null))
      map.putString("certificate", preferences.getString("$host.certificate", null))
      promise.resolve(map)
    } catch (error: Exception) {
      promise.reject("LOAD_TV_CERT_ERROR", error.message, error)
    }
  }

  @ReactMethod
  fun computePairingSecret(
    pin: String,
    peerModulus: String,
    peerExponent: String,
    promise: Promise
  ) {
    try {
      if (!Regex("^[0-9A-Fa-f]{6}$").matches(pin)) {
        promise.reject("INVALID_PIN", "The PIN must be exactly 6 hexadecimal characters.")
        return
      }

      val own = generateIdentity()
      val ownModulus = parseHexInteger(own["modulus"]!!)
      val ownExponent = parseHexInteger(own["exponent"]!!)
      val serverModulus = parseHexInteger(peerModulus)
      val serverExponent = parseHexInteger(peerExponent)

      val digest = MessageDigest.getInstance("SHA-256")
      digest.update(ownModulus)
      digest.update(ownExponent)
      digest.update(serverModulus)
      digest.update(serverExponent)
      digest.update(pin.substring(2).chunked(2).map { it.toInt(16).toByte() }.toByteArray())
      val hash = digest.digest()

      val expectedPrefix = pin.substring(0, 2).toInt(16)
      if (hash[0].toInt() and 0xff != expectedPrefix) {
        promise.reject("INVALID_PIN", "The PIN is incorrect. Check the code on the TV.")
        return
      }

      promise.resolve(hash.joinToString("") { "%02x".format(it) })
    } catch (error: Exception) {
      promise.reject("PAIRING_SECRET_ERROR", error.message, error)
    }
  }
}
